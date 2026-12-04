#requires -Version 7.0
# Owned-process test adapter. No global input, display setting or registry changes.
[CmdletBinding()]
param([Parameter(Mandatory)][int]$ProcessId,[Parameter(Mandatory)][string]$ExpectedExecutable,[Parameter(Mandatory)][ValidateSet('Alive','Inspect','Show','Hide','Tools','ToggleHotkey','ProbeHotkey','Exit')][string]$Action)
$ErrorActionPreference='Stop'
$process=Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
if($Action -eq 'Alive'){[pscustomobject]@{Alive=[bool]($process -and [IO.Path]::GetFullPath($process.Path) -ieq [IO.Path]::GetFullPath($ExpectedExecutable))} | ConvertTo-Json -Compress;return}
if(-not $process){throw 'Owned process is no longer running.'}
if([IO.Path]::GetFullPath($process.Path) -ine [IO.Path]::GetFullPath($ExpectedExecutable)){throw 'Owned executable identity mismatch.'}
if(-not('HashPadWindowAdapter' -as [type])){Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class HashPadWindowAdapter {
 public delegate bool EnumProc(IntPtr window,IntPtr data);
 [DllImport("user32.dll")]public static extern bool EnumWindows(EnumProc callback,IntPtr data);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr window,System.Text.StringBuilder name,int count);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr window);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr window,int command);
 [DllImport("user32.dll")]public static extern bool PostMessage(IntPtr window,uint message,IntPtr wparam,IntPtr lparam);
 [DllImport("user32.dll")]public static extern bool RegisterHotKey(IntPtr window,int id,uint modifiers,uint key);
 [DllImport("user32.dll")]public static extern bool UnregisterHotKey(IntPtr window,int id);
}
'@}
$script:ownedWindow=[IntPtr]::Zero
$selectedProcess=$ProcessId
$callback=[HashPadWindowAdapter+EnumProc]{param($window,$unused)
 [uint32]$owner=0;[void][HashPadWindowAdapter]::GetWindowThreadProcessId($window,[ref]$owner)
 if($owner -eq $selectedProcess){$name=[Text.StringBuilder]::new(256);[void][HashPadWindowAdapter]::GetClassName($window,$name,256);if($name.ToString().StartsWith('HashPadDesktop_')){$script:ownedWindow=$window;return $false}}
 return $true
}
[void][HashPadWindowAdapter]::EnumWindows($callback,[IntPtr]::Zero)
if($script:ownedWindow -eq [IntPtr]::Zero){throw 'Owned HashPad window not found.'}
switch($Action){
 'Show' {[void][HashPadWindowAdapter]::ShowWindow($script:ownedWindow,5)}
 'Hide' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0010,[IntPtr]::Zero,[IntPtr]::Zero)}
 'Tools' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0111,[IntPtr]1002,[IntPtr]::Zero)}
 'ToggleHotkey' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0111,[IntPtr]1003,[IntPtr]::Zero)}
 'Exit' {[void][HashPadWindowAdapter]::PostMessage($script:ownedWindow,0x0111,[IntPtr]1004,[IntPtr]::Zero)}
}
$available=$null
if($Action -eq 'ProbeHotkey'){$available=[HashPadWindowAdapter]::RegisterHotKey([IntPtr]::Zero,9123,0x4003,0x48);if($available){[void][HashPadWindowAdapter]::UnregisterHotKey([IntPtr]::Zero,9123)}}
[pscustomobject]@{ProcessId=$ProcessId;Window=$script:ownedWindow.ToInt64();Visible=[HashPadWindowAdapter]::IsWindowVisible($script:ownedWindow);Action=$Action;HotkeyAvailable=$available} | ConvertTo-Json -Compress
