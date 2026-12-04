// Native event-driven host. App content, snapshots and browser profile stay portable.
#include <windows.h>
#include <shellapi.h>
#include <shobjidl.h>
#include <dwmapi.h>
#include <wrl.h>
#include <WebView2.h>
#include <WebView2EnvironmentOptions.h>
#include "required-assets.h"
#include <filesystem>
#include <memory>
#include <string>
#include <sstream>
#include <stdexcept>
#include <vector>
#include <deque>
#include <functional>

using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Callback;
namespace fs = std::filesystem;
constexpr UINT TrayMessage = WM_APP + 11;
constexpr UINT RunTaskMessage = WM_APP + 12;
constexpr UINT ShowCommand = 1001, ToolsCommand = 1002, HotkeyCommand = 1003, ExitCommand = 1004;
constexpr wchar_t LocalRoot[] = L"https://hashpad.local/";

static void Check(HRESULT result) { if (FAILED(result)) throw result; }
template<class Interface, class Function> static auto Guarded(Function body) {
  return Callback<Interface>([body=std::move(body)](auto... args) noexcept -> HRESULT {
    try { return body(args...); } catch(HRESULT error) { return error; } catch(...) { return E_FAIL; }
  });
}
static bool Local(const std::wstring& value) { return value.rfind(LocalRoot, 0) == 0; }
static bool DocumentURI(const std::wstring& value) { return value.substr(0,value.find_first_of(L"?#")) == L"https://hashpad.local/index.html"; }
static bool External(const std::wstring& value) { return (value.rfind(L"https://", 0) == 0 || value.rfind(L"http://", 0) == 0) && value.size() < 32768 && value.find_first_of(L"\r\n") == std::wstring::npos; }
static std::wstring Take(LPWSTR value) { std::wstring result = value ? value : L""; CoTaskMemFree(value); return result; }
static void Output(const std::wstring& value) {
  int count = WideCharToMultiByte(CP_UTF8, 0, value.data(), static_cast<int>(value.size()), nullptr, 0, nullptr, nullptr);
  std::string text(static_cast<size_t>(count), '\0');
  WideCharToMultiByte(CP_UTF8, 0, value.data(), static_cast<int>(value.size()), text.data(), count, nullptr, nullptr);
  DWORD written = 0; WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), text.data(), static_cast<DWORD>(text.size()), &written, nullptr);
}

class App : public std::enable_shared_from_this<App> {
 public:
  HWND window = nullptr;
  bool closing = false, hotkey = false, trayReady = false, runningTask = false;
  bool exitPending = false, failurePending = false, browserGone = false, rendererFailed = false, navigationAllowed = true;
  int exitCode = 0;
  std::wstring lastURI = L"https://hashpad.local/index.html";
  std::deque<std::function<void()>> tasks;
  unsigned diagnosticPort = 0;
  fs::path root;
  std::wstring className;
  ComPtr<ICoreWebView2Environment> environment;
  ComPtr<ICoreWebView2Controller> controller;
  ComPtr<ICoreWebView2> web;
  UINT taskbarMessage = RegisterWindowMessageW(L"TaskbarCreated");

  bool Post(std::function<void()> task) {
    if(closing || tasks.size() >= 32)return false;
    tasks.push_back(std::move(task));
    if(!PostMessageW(window,RunTaskMessage,0,0)){tasks.pop_back();return false;}
    return true;
  }
  void RunTask() {
    if(closing || runningTask || tasks.empty())return;
    auto task=std::move(tasks.front());tasks.pop_front();runningTask=true;
    try{task();}catch(HRESULT error){Fail(error);}catch(...){Fail(E_FAIL);}
    runningTask=false;if(!tasks.empty())PostMessageW(window,RunTaskMessage,0,0);
  }
  void RequestExit() {
    if(exitPending || closing)return;
    if(!web){DestroyWindow(window);return;}
    if(rendererFailed){auto weak=weak_from_this();exitPending=true;Post([weak]{auto self=weak.lock();if(!self)return;self->exitPending=false;self->Show();if(MessageBoxW(self->window,L"The browser is unavailable. Exit and discard this session?",L"Exit HashPad?",MB_YESNO|MB_ICONWARNING|MB_DEFBUTTON2)==IDYES)DestroyWindow(self->window);});return;}
    exitPending=true;auto weak=weak_from_this();
    const HRESULT requested=web->ExecuteScript(L"typeof HashPadDesktopHasWork==='function' ? HashPadDesktopHasWork() : Boolean(location.hash || [...document.querySelectorAll('textarea')].some(n=>n.value))",Guarded<ICoreWebView2ExecuteScriptCompletedHandler>([weak](HRESULT status,LPCWSTR result)->HRESULT{
      auto self=weak.lock();if(!self || self->closing)return S_OK;
      const bool hasWork=FAILED(status) || !result || std::wstring(result)!=L"false";
      if(!self->Post([weak,hasWork]{auto owner=weak.lock();if(!owner || owner->closing)return;owner->exitPending=false;
        if(!hasWork){DestroyWindow(owner->window);return;}
        owner->Show();
        if(MessageBoxW(owner->window,L"This session contains work. Save a local snapshot, export a file, or copy its link before exiting.\n\nExit and discard the current session?",L"Exit HashPad?",MB_YESNO|MB_ICONWARNING|MB_DEFBUTTON2)==IDYES)DestroyWindow(owner->window);
      }))self->exitPending=false;
      return S_OK;
    }).Get());
    if(FAILED(requested)){exitPending=false;auto weakSelf=weak_from_this();Post([weakSelf]{auto self=weakSelf.lock();if(!self)return;self->Show();if(MessageBoxW(self->window,L"The browser is unavailable. Exit and discard this session?",L"Exit HashPad?",MB_YESNO|MB_ICONWARNING|MB_DEFBUTTON2)==IDYES)DestroyWindow(self->window);});}
  }
  void BrowserFailed(COREWEBVIEW2_PROCESS_FAILED_KIND kind) {
    if(failurePending || closing)return;
    if(kind!=COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED && kind!=COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED && kind!=COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED)return;
    failurePending=true;rendererFailed=true;browserGone=kind==COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED;auto weak=weak_from_this();
    Post([weak]{auto self=weak.lock();if(!self || self->closing)return;self->Show();
      const int choice=MessageBoxW(self->window,L"The browser stopped. Retry restores the last sealed URL held in memory. Changes after that save may be lost.\n\nCancel keeps this window open.",L"HashPad Recovery",MB_RETRYCANCEL|MB_ICONWARNING);
      self->failurePending=false;if(choice!=IDRETRY)return;
      self->navigationAllowed=true;
      if(self->browserGone){if(self->controller)self->controller->Close();self->web.Reset();self->controller.Reset();self->environment.Reset();self->Start();}
      else Check(self->web->Navigate(self->lastURI.c_str()));
    });
  }

  void Tray(bool add) {
    NOTIFYICONDATAW icon{}; icon.cbSize = sizeof(icon); icon.hWnd = window; icon.uID = 1;
    icon.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP; icon.uCallbackMessage = TrayMessage;
    icon.hIcon = LoadIconW(GetModuleHandleW(nullptr), MAKEINTRESOURCEW(101));
    wcscpy_s(icon.szTip, L"HashPad — Close hides to tray; Exit quits");
    trayReady=add && Shell_NotifyIconW(NIM_ADD,&icon)!=FALSE;
    if(!add)Shell_NotifyIconW(NIM_DELETE,&icon);
    if(add && !trayReady)Show();
    if (add) { icon.uVersion = NOTIFYICON_VERSION_4; Shell_NotifyIconW(NIM_SETVERSION, &icon); }
  }
  void Show() { ShowWindow(window, IsIconic(window) ? SW_RESTORE : SW_SHOW); SetForegroundWindow(window); if (controller) controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC); }
  void Menu() {
    HMENU menu = CreatePopupMenu(); if (!menu) return;
    AppendMenuW(menu, MF_STRING, ShowCommand, IsWindowVisible(window) ? L"Hide HashPad" : L"Show HashPad");
    AppendMenuW(menu, MF_STRING | (web ? 0 : MF_GRAYED), ToolsCommand, L"Show Tools");
    AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(menu, MF_STRING | (hotkey ? MF_CHECKED : 0), HotkeyCommand, L"Global Shortcut: Ctrl+Alt+H");
    AppendMenuW(menu, MF_STRING, ExitCommand, L"Exit");
    POINT position{}; GetCursorPos(&position); SetForegroundWindow(window);
    const UINT command = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON, position.x, position.y, 0, window, nullptr);
    DestroyMenu(menu); if (command) Command(command); PostMessageW(window, WM_NULL, 0, 0);
  }
  void Command(UINT command) {
    if (command == ShowCommand) { if (IsWindowVisible(window) && trayReady) ShowWindow(window, SW_HIDE); else Show(); }
    else if (command == ToolsCommand && web) { Show(); web->ExecuteScript(L"if(document.getElementById('drawerToggle')?.getAttribute('aria-expanded')!=='true')document.getElementById('drawerToggle')?.click();", nullptr); }
    else if (command == HotkeyCommand) {
      if (hotkey) { UnregisterHotKey(window, 1); hotkey = false; }
      else if (RegisterHotKey(window, 1, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, 'H')) hotkey = true;
      else MessageBoxW(window, L"Ctrl+Alt+H is already used by another app. No system setting was changed.", L"HashPad Shortcut", MB_OK | MB_ICONINFORMATION);
    } else if (command == ExitCommand) RequestExit();
  }
  void Resize() { if (controller && window) { RECT bounds{}; GetClientRect(window, &bounds); controller->put_Bounds(bounds); } }
  void Visibility(bool visible) { if(controller) { controller->put_IsVisible(visible ? TRUE : FALSE); if(visible){Resize();controller->NotifyParentWindowPositionChanged();} } }
  void Fail(HRESULT error) {
    if (closing) return;
    exitCode=3;Show();
    std::wostringstream message; message << L"HashPad could not open its local browser. Check that Microsoft Edge WebView2 Runtime is installed and that the package folder is writable.\n\nError: 0x" << std::hex << static_cast<unsigned long>(error);
    MessageBoxW(window, message.str().c_str(), L"HashPad Desktop", MB_OK | MB_ICONERROR);
    DestroyWindow(window);
  }
  void Shutdown() {
    if (closing) return; closing = true;
    if (hotkey) { UnregisterHotKey(window, 1); hotkey = false; }
    Tray(false);
    if (controller) controller->Close();
    tasks.clear();
    web.Reset(); controller.Reset(); environment.Reset();
  }
  void Download(ICoreWebView2DownloadStartingEventArgs* args) {
    LPWSTR suggested = nullptr; Check(args->get_ResultFilePath(&suggested));
    const auto filename = fs::path(Take(suggested)).filename().wstring();
    ComPtr<IFileSaveDialog> picker; Check(CoCreateInstance(CLSID_FileSaveDialog, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&picker)));
    FILEOPENDIALOGOPTIONS flags{}; Check(picker->GetOptions(&flags));
    Check(picker->SetOptions(flags | FOS_FORCEFILESYSTEM | FOS_OVERWRITEPROMPT | FOS_DONTADDTORECENT));
    const auto exportFolder = root / L"Data" / L"Exports";
    for(const auto& folder:{root/L"Data",exportFolder}){const DWORD attrs=GetFileAttributesW(folder.c_str());if(attrs!=INVALID_FILE_ATTRIBUTES && (attrs&FILE_ATTRIBUTE_REPARSE_POINT))throw E_ACCESSDENIED;}
    fs::create_directories(exportFolder);
    ComPtr<IShellItem> startFolder; Check(SHCreateItemFromParsingName(exportFolder.c_str(), nullptr, IID_PPV_ARGS(&startFolder))); Check(picker->SetFolder(startFolder.Get()));
    Check(picker->SetTitle(L"Save HashPad Export")); Check(picker->SetFileName(filename.c_str()));
    const HRESULT shown = picker->Show(window);
    if (shown == HRESULT_FROM_WIN32(ERROR_CANCELLED)) { args->put_Cancel(TRUE); args->put_Handled(TRUE); return; }
    Check(shown); ComPtr<IShellItem> result; Check(picker->GetResult(&result));
    LPWSTR selected = nullptr; Check(result->GetDisplayName(SIGDN_FILESYSPATH, &selected)); const auto path = Take(selected);
    Check(args->put_ResultFilePath(path.c_str())); Check(args->put_Handled(TRUE));
  }
  void Configure() {
    auto weak = weak_from_this(); EventRegistrationToken token{};
    ComPtr<ICoreWebView2_3> local; Check(web.As(&local));
    Check(local->SetVirtualHostNameToFolderMapping(L"hashpad.local", (root / L"app").c_str(), COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY));
    ComPtr<ICoreWebView2Settings> settings; Check(web->get_Settings(&settings));
    Check(settings->put_AreDevToolsEnabled(diagnosticPort ? TRUE : FALSE));
    Check(settings->put_IsWebMessageEnabled(FALSE));
    ComPtr<ICoreWebView2Settings3> accelerators;
    if(SUCCEEDED(settings.As(&accelerators)))Check(accelerators->put_AreBrowserAcceleratorKeysEnabled(FALSE));
    ComPtr<ICoreWebView2Settings4> forms;
    if (SUCCEEDED(settings.As(&forms))) { forms->put_IsPasswordAutosaveEnabled(FALSE); forms->put_IsGeneralAutofillEnabled(FALSE); }
    ComPtr<ICoreWebView2Settings8> reputation;
    if (SUCCEEDED(settings.As(&reputation))) reputation->put_IsReputationCheckingRequired(FALSE);
    Check(web->AddScriptToExecuteOnDocumentCreated(L"Object.defineProperty(globalThis,'HashPadHost',{value:Object.freeze({desktop:true,shareBaseURL:'https://textarea-my-b9v.pages.dev/'}),writable:false,configurable:false});", nullptr));
    ComPtr<ICoreWebView2_22> resources;
    if (SUCCEEDED(web.As(&resources))) Check(resources->AddWebResourceRequestedFilterWithRequestSourceKinds(L"*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL, COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL));
    else Check(web->AddWebResourceRequestedFilter(L"*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL));
    Check(web->add_WebResourceRequested(Guarded<ICoreWebView2WebResourceRequestedEventHandler>([weak](ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT {
      auto self = weak.lock(); if (!self || self->closing) return S_OK;
      ComPtr<ICoreWebView2WebResourceRequest> request; HRESULT hr = args->get_Request(&request); if (FAILED(hr)) return hr;
      LPWSTR raw = nullptr; hr = request->get_Uri(&raw); if (FAILED(hr)) return hr; const auto uri = Take(raw);
      if (Local(uri) || uri.rfind(L"blob:https://hashpad.local/", 0) == 0 || uri == L"about:blank") return S_OK;
      ComPtr<ICoreWebView2WebResourceResponse> response;
      hr = self->environment->CreateWebResourceResponse(nullptr, 403, L"Remote Resources Disabled", L"Content-Type: text/plain", &response);
      return FAILED(hr) ? hr : args->put_Response(response.Get());
    }).Get(), &token));
    Check(web->add_NavigationStarting(Guarded<ICoreWebView2NavigationStartingEventHandler>([weak](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT {
      auto self = weak.lock(); if (!self || self->closing) return S_OK;
      LPWSTR raw = nullptr; HRESULT hr = args->get_Uri(&raw); if (FAILED(hr)) return hr; const auto uri = Take(raw);
      if (DocumentURI(uri) && self->navigationAllowed){self->navigationAllowed=false;return S_OK;}
      args->put_Cancel(TRUE); BOOL initiated = FALSE; args->get_IsUserInitiated(&initiated);
      if (initiated && External(uri) && !Local(uri)) ShellExecuteW(self->window, L"open", uri.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
      return S_OK;
    }).Get(), &token));
    Check(web->add_NewWindowRequested(Guarded<ICoreWebView2NewWindowRequestedEventHandler>([weak](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
      auto self = weak.lock(); if (!self || self->closing) return S_OK;
      args->put_Handled(TRUE); LPWSTR raw = nullptr; HRESULT hr = args->get_Uri(&raw); if (FAILED(hr)) return hr;
      const auto uri = Take(raw); BOOL initiated = FALSE; args->get_IsUserInitiated(&initiated);
      if (initiated && External(uri) && !Local(uri)) ShellExecuteW(self->window, L"open", uri.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
      return S_OK;
    }).Get(), &token));
    Check(web->add_PermissionRequested(Guarded<ICoreWebView2PermissionRequestedEventHandler>([weak](ICoreWebView2*, ICoreWebView2PermissionRequestedEventArgs* args) -> HRESULT {
      auto self = weak.lock(); if (!self || self->closing) return S_OK;
      LPWSTR raw = nullptr; const HRESULT read = args->get_Uri(&raw); if (FAILED(read)) return read; const auto uri = Take(raw);
      COREWEBVIEW2_PERMISSION_KIND kind{}; BOOL initiated = FALSE; args->get_PermissionKind(&kind); args->get_IsUserInitiated(&initiated);
      auto state = COREWEBVIEW2_PERMISSION_STATE_DENY;
      if (Local(uri) && kind == COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ && initiated) state = COREWEBVIEW2_PERMISSION_STATE_ALLOW;
      if (Local(uri) && kind == COREWEBVIEW2_PERMISSION_KIND_CAMERA){
        ComPtr<ICoreWebView2Deferral> deferral;Check(args->GetDeferral(&deferral));ComPtr<ICoreWebView2PermissionRequestedEventArgs> saved=args;
        if(!self->Post([weak,saved,deferral]{auto owner=weak.lock();try{const bool allowed=owner && !owner->closing && MessageBoxW(owner->window,L"Allow the local HashPad window to use the camera for QR scanning?",L"HashPad Camera Permission",MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2)==IDYES;saved->put_State(allowed?COREWEBVIEW2_PERMISSION_STATE_ALLOW:COREWEBVIEW2_PERMISSION_STATE_DENY);}catch(...){saved->put_State(COREWEBVIEW2_PERMISSION_STATE_DENY);}deferral->Complete();})){args->put_State(COREWEBVIEW2_PERMISSION_STATE_DENY);deferral->Complete();}return S_OK;
      }
      return args->put_State(state);
    }).Get(), &token));
    Check(web->add_DocumentTitleChanged(Guarded<ICoreWebView2DocumentTitleChangedEventHandler>([weak](ICoreWebView2* sender, IUnknown*) -> HRESULT {
      auto self = weak.lock(); if (!self || self->closing) return S_OK;
      LPWSTR title = nullptr; if (SUCCEEDED(sender->get_DocumentTitle(&title))) { const auto text = Take(title); SetWindowTextW(self->window, text.substr(0, 180).c_str()); } return S_OK;
    }).Get(), &token));
    ComPtr<ICoreWebView2_4> downloads; Check(web.As(&downloads));
    Check(downloads->add_DownloadStarting(Guarded<ICoreWebView2DownloadStartingEventHandler>([weak](ICoreWebView2*, ICoreWebView2DownloadStartingEventArgs* args) -> HRESULT {
      auto self = weak.lock(); if (!self || self->closing) { args->put_Cancel(TRUE); return S_OK; }
      ComPtr<ICoreWebView2Deferral> deferral;Check(args->GetDeferral(&deferral));ComPtr<ICoreWebView2DownloadStartingEventArgs> saved=args;
      if(!self->Post([weak,saved,deferral]{auto owner=weak.lock();try{if(!owner || owner->closing)saved->put_Cancel(TRUE);else owner->Download(saved.Get());}catch(...){saved->put_Cancel(TRUE);if(owner && !owner->closing)MessageBoxW(owner->window,L"Export could not be saved. Your note remains in HashPad.",L"HashPad Export",MB_OK|MB_ICONERROR);}deferral->Complete();})){args->put_Cancel(TRUE);deferral->Complete();}return S_OK;
    }).Get(), &token));
    Check(web->add_SourceChanged(Guarded<ICoreWebView2SourceChangedEventHandler>([weak](ICoreWebView2* sender,ICoreWebView2SourceChangedEventArgs*)->HRESULT{auto self=weak.lock();if(!self || self->closing)return S_OK;LPWSTR raw=nullptr;Check(sender->get_Source(&raw));const auto uri=Take(raw);if(DocumentURI(uri))self->lastURI=uri;return S_OK;}).Get(),&token));
    Check(web->add_ProcessFailed(Guarded<ICoreWebView2ProcessFailedEventHandler>([weak](ICoreWebView2*,ICoreWebView2ProcessFailedEventArgs* args)->HRESULT{auto self=weak.lock();if(!self || self->closing)return S_OK;COREWEBVIEW2_PROCESS_FAILED_KIND kind{};Check(args->get_ProcessFailedKind(&kind));self->BrowserFailed(kind);return S_OK;}).Get(),&token));
    Check(web->add_NavigationCompleted(Guarded<ICoreWebView2NavigationCompletedEventHandler>([weak](ICoreWebView2*,ICoreWebView2NavigationCompletedEventArgs* args)->HRESULT{auto self=weak.lock();if(!self || self->closing)return S_OK;BOOL success=FALSE;Check(args->get_IsSuccess(&success));if(success)self->rendererFailed=false;return S_OK;}).Get(),&token));
    Resize(); Visibility(IsWindowVisible(window)!=FALSE);navigationAllowed=true;Check(web->Navigate(lastURI.c_str()));
  }
  void Start() {
    const auto profile = root / L"Data" / (diagnosticPort ? L"TestProfile" : L"WebView2");
    for(const auto& folder : {root/L"Data",profile}) { const DWORD attributes=GetFileAttributesW(folder.c_str()); if(attributes!=INVALID_FILE_ATTRIBUTES && (attributes&FILE_ATTRIBUTE_REPARSE_POINT))throw HRESULT_FROM_WIN32(ERROR_REPARSE_TAG_INVALID); }
    fs::create_directories(profile);
    auto options = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
    std::wstring flags = L"--disable-background-networking --disable-component-update --disable-sync --disable-domain-reliability";
    if (diagnosticPort) flags += L" --remote-debugging-address=127.0.0.1 --remote-debugging-port=" + std::to_wstring(diagnosticPort);
    Check(options->put_AdditionalBrowserArguments(flags.c_str()));
    ComPtr<ICoreWebView2EnvironmentOptions3> crash; if (SUCCEEDED(options.As(&crash))) Check(crash->put_IsCustomCrashReportingEnabled(TRUE));
    auto weak = weak_from_this();
    Check(CreateCoreWebView2EnvironmentWithOptions(nullptr, profile.c_str(), options.Get(), Guarded<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>([weak](HRESULT result, ICoreWebView2Environment* value) -> HRESULT {
      auto self = weak.lock(); if (!self || self->closing) return S_OK;
      if (FAILED(result)) { self->Post([weak,result]{if(auto owner=weak.lock())owner->Fail(result);}); return S_OK; }
      self->environment = value;
      const HRESULT created = value->CreateCoreWebView2Controller(self->window, Guarded<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>([weak](HRESULT status, ICoreWebView2Controller* controller) -> HRESULT {
        auto owner = weak.lock(); if (!owner || owner->closing) { if (controller) controller->Close(); return S_OK; }
        if (FAILED(status)) { owner->Post([weak,status]{if(auto self=weak.lock())self->Fail(status);}); return S_OK; }
        owner->controller = controller;
        try { Check(controller->get_CoreWebView2(&owner->web)); owner->Configure(); } catch (HRESULT error) { owner->Post([weak,error]{if(auto self=weak.lock())self->Fail(error);}); } catch (...) { owner->Post([weak]{if(auto self=weak.lock())self->Fail(E_FAIL);}); }
        return S_OK;
      }).Get());
      if (FAILED(created))self->Post([weak,created]{if(auto owner=weak.lock())owner->Fail(created);});return S_OK;
    }).Get()));
  }
};

static LRESULT CALLBACK WindowProc(HWND window, UINT message, WPARAM wparam, LPARAM lparam) {
  auto self = reinterpret_cast<App*>(GetWindowLongPtrW(window, GWLP_USERDATA));
  if (message == WM_NCCREATE) { self = static_cast<App*>(reinterpret_cast<CREATESTRUCTW*>(lparam)->lpCreateParams); self->window = window; SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(self)); }
  if (!self) return DefWindowProcW(window, message, wparam, lparam);
  if (message == self->taskbarMessage) { self->Tray(true); return 0; }
  switch (message) {
    case WM_CLOSE: ShowWindow(window, self->trayReady?SW_HIDE:SW_MINIMIZE); return 0;
    case WM_SIZE: self->Resize();self->Visibility(wparam!=SIZE_MINIMIZED && IsWindowVisible(window));return 0;
    case RunTaskMessage: self->RunTask();return 0;
    case WM_SHOWWINDOW: self->Visibility(wparam!=FALSE); return 0;
    case WM_MOVE: if(self->controller)self->controller->NotifyParentWindowPositionChanged(); return 0;
    case WM_COMMAND: self->Command(LOWORD(wparam)); return 0;
    case WM_HOTKEY: self->Command(ShowCommand); return 0;
    case WM_DPICHANGED: { const auto bounds = reinterpret_cast<RECT*>(lparam); SetWindowPos(window, nullptr, bounds->left, bounds->top, bounds->right-bounds->left, bounds->bottom-bounds->top, SWP_NOZORDER|SWP_NOACTIVATE); return 0; }
    case TrayMessage: { const UINT action = LOWORD(lparam); if (action == WM_CONTEXTMENU) self->Menu(); else if (action == NIN_SELECT || action == NIN_KEYSELECT || action == WM_LBUTTONDBLCLK) self->Show(); return 0; }
    case WM_DESTROY: self->Shutdown(); PostQuitMessage(0); return 0;
    default: return DefWindowProcW(window, message, wparam, lparam);
  }
}

int WINAPI wWinMain(_In_ HINSTANCE instance, _In_opt_ HINSTANCE, _In_ PWSTR, _In_ int show) {
  int count = 0; LPWSTR* args = CommandLineToArgvW(GetCommandLineW(), &count);
  if(!args)return 2;
  bool tray = false, probe = false; unsigned port = 0;
  for (int i=1; i<count; ++i) {
    const std::wstring arg = args[i];
    if (arg == L"--tray") tray = true;
    else if (arg == L"--probe-runtime") probe = true;
    else if (arg == L"--test-port" && i+1<count) { try { const std::wstring number = args[++i];if(port || number.empty() || number.find_first_not_of(L"0123456789")!=std::wstring::npos)throw std::invalid_argument("port");const auto parsed=std::stoul(number);if(parsed<1024 || parsed>65535)throw std::invalid_argument("port");port=static_cast<unsigned>(parsed); } catch (...) { LocalFree(args); return 2; } }
    else { LocalFree(args); return 2; }
  }
  LocalFree(args);
  const HRESULT com = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
  if (FAILED(com)) return 2;
  LPWSTR version = nullptr; const HRESULT runtime = GetAvailableCoreWebView2BrowserVersionString(nullptr, &version);
  if (probe) { Output(SUCCEEDED(runtime) ? Take(version)+L"\n" : L"WebView2 Runtime unavailable\n"); CoUninitialize(); return SUCCEEDED(runtime) ? 0 : 3; }
  CoTaskMemFree(version);
  if (FAILED(runtime)) { MessageBoxW(nullptr,L"Microsoft Edge WebView2 Runtime is required. HashPad does not install it automatically. See the included desktop guide.",L"HashPad Desktop",MB_OK|MB_ICONERROR);CoUninitialize();return 3; }
  std::vector<wchar_t> path(32768); const DWORD length = GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
  if (!length || length >= path.size()) { CoUninitialize(); return 2; }
  const fs::path root = fs::path(path.data()).parent_path();
  std::error_code filesystemError;
  bool complete=true;for(const auto asset:RequiredAssets){if(!fs::is_regular_file(root/L"app"/asset,filesystemError)){complete=false;break;}}
  if (!complete) { MessageBoxW(nullptr,L"The app folder is incomplete or unreadable. Extract the entire HashPad ZIP again, keeping HashPadDesktop.exe beside its app folder.",L"HashPad Desktop",MB_OK|MB_ICONERROR);CoUninitialize();return 2; }
  unsigned long long identity = 1469598103934665603ULL; for (wchar_t c : root.wstring()) { identity ^= static_cast<unsigned long long>(towlower(c)); identity *= 1099511628211ULL; }
  const auto name = L"HashPadDesktop_" + std::to_wstring(identity);
  HANDLE mutex = CreateMutexW(nullptr, FALSE, (L"Local\\"+name).c_str());
  if (!mutex) { CoUninitialize(); return 2; }
  if (GetLastError() == ERROR_ALREADY_EXISTS) { HWND other = FindWindowW(name.c_str(), nullptr); if (other) { ShowWindow(other,SW_RESTORE);SetForegroundWindow(other); } CloseHandle(mutex);CoUninitialize();return 0; }
  auto app = std::make_shared<App>(); app->root=root;app->className=name;app->diagnosticPort=port;
  WNDCLASSEXW cls{};cls.cbSize=sizeof(cls);cls.lpfnWndProc=WindowProc;cls.hInstance=instance;cls.lpszClassName=name.c_str();cls.hCursor=LoadCursorW(nullptr,IDC_ARROW);cls.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(101));cls.hbrBackground=static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH));
  int result = 0;
  if (!RegisterClassExW(&cls)) result=2;
  else {
    HWND window=CreateWindowExW(0,name.c_str(),L"HashPad Desktop",WS_OVERLAPPEDWINDOW,CW_USEDEFAULT,CW_USEDEFAULT,1100,800,nullptr,nullptr,instance,app.get());
    if (!window) result=2;
    else {
      BOOL dark=TRUE;DwmSetWindowAttribute(window,20,&dark,sizeof(dark));COLORREF caption=RGB(20,20,23);DwmSetWindowAttribute(window,35,&caption,sizeof(caption));
      app->Tray(true);if(!tray)ShowWindow(window,show);UpdateWindow(window);
      try { app->Start(); } catch(HRESULT error) { app->Fail(error); } catch(...) { app->Fail(E_FAIL); }
      MSG message{};int received=0;while((received=GetMessageW(&message,nullptr,0,0))>0){TranslateMessage(&message);DispatchMessageW(&message);}if(received<0)result=2;
    }
  }
  if(app->exitCode)result=app->exitCode;app->Shutdown();app.reset();CloseHandle(mutex);CoUninitialize();return result;
}
