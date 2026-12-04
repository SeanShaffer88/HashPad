#requires -Version 7.0
# Owned-process test adapter. No global input, display setting or registry changes.
[CmdletBinding()]
param([Parameter(Mandatory)][int]$ProcessId,[Parameter(Mandatory)][string]$ExpectedExecutable,[Parameter(Mandatory)][ValidateSet('Alive','Inspect','Show','Hide','Tools','ToggleHotkey','ProbeHotkey','Exit','Minimize','Restore','ResizeSmall','ResizeLarge','TrayRecreate','DialogInspect','DialogReply')][string]$Action,[ValidateSet('Yes','No','Retry','Cancel','OK','Save')][string]$Reply,[string]$DialogTitle)
$ErrorActionPreference='Stop'
$process=Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
if($Action -eq 'Alive'){[pscustomobject]@{Alive=[bool]($process -and [IO.Path]::GetFullPath($process.Path) -ieq [IO.Path]::GetFullPath($ExpectedExecutable))} | ConvertTo-Json -Compress;return}
if(-not $process){throw 'Owned process is no longer running.'}
if([IO.Path]::GetFullPath($process.Path) -ine [IO.Path]::GetFullPath($ExpectedExecutable)){throw 'Owned executable identity mismatch.'}
if(-not('HashPadWindowAdapter' -as [type])){Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class HashPadWindowAdapter {
 [StructLayout(LayoutKind.Sequential)]public struct Rect {public int Left,Top,Right,Bottom;}
 [DllImport("user32.dll")]public static extern bool GetClientRect(IntPtr window,out Rect rect);
 public delegate bool EnumProc(IntPtr window,IntPtr data);
 [DllImport("user32.dll")]public static extern bool EnumWindows(EnumProc callback,IntPtr data);
 [DllImport("user32.dll")]public static extern bool EnumChildWindows(IntPtr parent,EnumProc callback,IntPtr data);
 [DllImport("user32.dll")]public static extern int GetDlgCtrlID(IntPtr window);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr window,System.Text.StringBuilder name,int count);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr window);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr window,int command);
 [DllImport("user32.dll")]public static extern bool PostMessage(IntPtr window,uint message,IntPtr wparam,IntPtr lparam);
 [DllImport("user32.dll")]public static extern bool RegisterHotKey(IntPtr window,int id,uint modifiers,uint key);
 [DllImport("user32.dll")]public static extern bool UnregisterHotKey(IntPtr window,int id);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr window,System.Text.StringBuilder text,int count);
 [DllImport("user32.dll")]public static extern IntPtr GetDlgItem(IntPtr window,int id);
 [DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int width,int height,uint flags);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern uint RegisterWindowMessage(string name);
}
'@}
$script:ownedWindow=[IntPtr]::Zero
$script:ownedDialogs=[Collections.Generic.List[object]]::new()
$selectedProcess=$ProcessId
$callback=[HashPadWindowAdapter+EnumProc]{param($window,$unused)
 [uint32]$owner=0;[void][HashPadWindowAdapter]::GetWindowThreadProcessId($window,[ref]$owner)
 if($owner -eq $selectedProcess){$name=[Text.StringBuilder]::new(256);[void][HashPadWindowAdapter]::GetClassName($window,$name,256);if($name.ToString().StartsWith('HashPadDesktop_')){$script:ownedWindow=$window};if($name.ToString() -eq '#32770'){ $title=[Text.StringBuilder]::new(256);[void][HashPadWindowAdapter]::GetWindowText($window,$title,256);$script:ownedDialogs.Add([pscustomobject]@{Window=$window.ToInt64();Title=$title.ToString()})}}
 return $true
}
[void][HashPadWindowAdapter]::EnumWindows($callback,[IntPtr]::Zero)
if($Action -eq 'DialogInspect'){
 foreach($dialog in $script:ownedDialogs){$script:buttons=[Collections.Generic.List[object]]::new();$childCallback=[HashPadWindowAdapter+EnumProc]{param($child,$unused) $class=[Text.StringBuilder]::new(128);[void][HashPadWindowAdapter]::GetClassName($child,$class,128);if($class.ToString() -eq 'Button'){$label=[Text.StringBuilder]::new(128);[void][HashPadWindowAdapter]::GetWindowText($child,$label,128);$script:buttons.Add([pscustomobject]@{Id=[HashPadWindowAdapter]::GetDlgCtrlID($child);Label=$label.ToString()})};return $true};[void][HashPadWindowAdapter]::EnumChildWindows([IntPtr]$dialog.Window,$childCallback,[IntPtr]::Zero);$dialog | Add-Member -NotePropertyName Buttons -NotePropertyValue @($script:buttons.ToArray())}
 ConvertTo-Json -InputObject @($script:ownedDialogs.ToArray()) -Depth 4 -Compress;return
}
if($Action -eq 'DialogReply'){
 if(-not $Reply -or $DialogTitle -notin @('Exit HashPad?','HashPad Recovery','HashPad Desktop','HashPad Export','HashPad Camera Permission','Save HashPad Export')){throw 'Explicit supported reply and exact owned dialog title required.'}
 $matches=@($script:ownedDialogs | Where-Object {$_.Title -ceq $DialogTitle});if($matches.Count -ne 1){throw 'Owned dialog missing or ambiguous.'}
 $id=@{Yes=6;No=7;Retry=4;Cancel=2;OK=1;Save=1}[$Reply];$button=[HashPadWindowAdapter]::GetDlgItem([IntPtr]$matches[0].Window,$id)
 if($button -eq [IntPtr]::Zero -and $Reply -eq 'OK'){$candidate=[HashPadWindowAdapter]::GetDlgItem([IntPtr]$matches[0].Window,2);$label=[Text.StringBuilder]::new(128);[void][HashPadWindowAdapter]::GetWindowText($candidate,$label,128);if($label.ToString() -ceq 'OK'){$button=$candidate}}
 if($button -eq [IntPtr]::Zero){throw 'Owned dialog button missing.'}
 [void][HashPadWindowAdapter]::PostMessage($button,0x00F5,[IntPtr]::Zero,[IntPtr]::Zero)
 [pscustomobject]@{Title=$DialogTitle;Reply=$Reply;ProcessId=$ProcessId}|ConvertTo-Json -Compress;return
}
if($script:ownedWindow -eq [IntPtr]::Zero){throw 'Owned HashPad window not found.'}
switch($Action){
 'Show' {[void][HashPadWindowAdapter]::ShowWindow($script:ownedWindow,5)}
 'Hide' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0010,[IntPtr]::Zero,[IntPtr]::Zero)}
 'Tools' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0111,[IntPtr]1002,[IntPtr]::Zero)}
 'ToggleHotkey' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0111,[IntPtr]1003,[IntPtr]::Zero)}
 'Exit' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0111,[IntPtr]1004,[IntPtr]::Zero)}
 'Minimize' {[void][HashPadWindowAdapter]::ShowWindow($script:ownedWindow,6)}
 'Restore' {[void][HashPadWindowAdapter]::ShowWindow($script:ownedWindow,9)}
 'ResizeSmall' {[void][HashPadWindowAdapter]::SetWindowPos($script:ownedWindow,[IntPtr]::Zero,0,0,420,500,0x0006)}
 'ResizeLarge' {[void][HashPadWindowAdapter]::SetWindowPos($script:ownedWindow,[IntPtr]::Zero,0,0,1200,850,0x0006)}
 'TrayRecreate' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,[HashPadWindowAdapter]::RegisterWindowMessage('TaskbarCreated'),[IntPtr]::Zero,[IntPtr]::Zero)}
}
$available=$null
if($Action -eq 'ProbeHotkey'){$available=[HashPadWindowAdapter]::RegisterHotKey([IntPtr]::Zero,9123,0x4003,0x48);if($available){[void][HashPadWindowAdapter]::UnregisterHotKey([IntPtr]::Zero,9123)}}
$bounds=[HashPadWindowAdapter+Rect]::new();[void][HashPadWindowAdapter]::GetClientRect($script:ownedWindow,[ref]$bounds)
[pscustomobject]@{ProcessId=$ProcessId;Window=$script:ownedWindow.ToInt64();Visible=[HashPadWindowAdapter]::IsWindowVisible($script:ownedWindow);ClientWidth=$bounds.Right;ClientHeight=$bounds.Bottom;Action=$Action;HotkeyAvailable=$available} | ConvertTo-Json -Compress
