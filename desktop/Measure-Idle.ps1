#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][int]$ProcessId,[Parameter(Mandatory)][string]$ExpectedExecutable,[Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference='Stop'
$root=Split-Path ([IO.Path]::GetFullPath($ExpectedExecutable)) -Parent
$profile=Join-Path $root 'Data'
function OwnedProcess {
 $native=Get-Process -Id $ProcessId -ErrorAction Stop
 if($native.Path -ine [IO.Path]::GetFullPath($ExpectedExecutable)){throw 'Process identity mismatch.'}
 $ids=@($ProcessId)+@(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object {$_.CommandLine -and $_.CommandLine.Contains($profile)} | ForEach-Object {[int]$_.ProcessId})
 $rows=@{};foreach($id in $ids){$item=Get-Process -Id $id -ErrorAction SilentlyContinue;if($item){if($null -eq $item.TotalProcessorTime){throw 'CPU counter unavailable.'};$rows[$id]=@{cpu=$item.TotalProcessorTime.TotalSeconds;workingSet=$item.WorkingSet64;privateBytes=$item.PrivateMemorySize64}}};if($rows.Count -lt 2){throw 'Expected owned WebView2 process group is missing.'};return $rows
}
$samples=[Collections.Generic.List[object]]::new()
$exeHash=(Get-FileHash -LiteralPath $ExpectedExecutable).Hash.ToLowerInvariant()
foreach($state in @('Hidden','Shown')){
 $action=if($state -eq 'Hidden'){'Hide'}else{'Show'}
 & (Join-Path $PSScriptRoot 'Window-Test-Adapter.ps1') -ProcessId $ProcessId -ExpectedExecutable $ExpectedExecutable -Action $action | Out-Null
 Start-Sleep -Seconds 3
 for($index=0;$index -lt 3;$index++){
  $before=OwnedProcess;$clock=[Diagnostics.Stopwatch]::StartNew();Start-Sleep -Seconds 5;$after=OwnedProcess;$clock.Stop();$cpu=0.0;$working=0L;$private=0L;$churn=$false
  foreach($key in $after.Keys){$working+=$after[$key].workingSet;$private+=$after[$key].privateBytes;if($before.ContainsKey($key)){$cpu+=[Math]::Max(0,$after[$key].cpu-$before[$key].cpu)}else{$churn=$true}}
  $samples.Add(@{state=$state;seconds=$clock.Elapsed.TotalSeconds;cpuSeconds=$cpu;coreEquivalentPercent=100*$cpu/$clock.Elapsed.TotalSeconds;workingSetBytes=$working;privateBytes=$private;processCount=$after.Count;pidChurn=$churn})
 }
}
$result=@{schemaVersion=1;executableSha256=$exeHash;logicalProcessors=[Environment]::ProcessorCount;samples=@($samples.ToArray());context='Native host and its profile-matched WebView2 processes. No CDP connection. Shown does not guarantee foreground or lack of occlusion. Other desktop clients/power state uncontrolled. CPU is core-equivalent: 100 * group CPU seconds / elapsed seconds. No stack attribution or zero-overhead claim.'}
$result|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $Destination
$result|ConvertTo-Json -Depth 6
