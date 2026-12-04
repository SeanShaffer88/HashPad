#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Executable,[Parameter(Mandatory)][string]$SitePath,[Parameter(Mandatory)][string]$SdkPath,[Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference='Stop'
$project=Split-Path $PSScriptRoot -Parent
$assets=@(Get-Content -Raw -LiteralPath (Join-Path $project 'public-assets.json') | ConvertFrom-Json)
$target=[IO.Path]::GetFullPath($Destination)
if(Test-Path -LiteralPath $target){throw 'Choose a new package destination; existing files and profiles are never replaced.'}
$binary=Get-Item -LiteralPath $Executable
if($binary.PSIsContainer -or $binary.LinkType -or $binary.Name -ne 'HashPadDesktop.exe'){throw 'Supply the verified HashPadDesktop.exe build.'}
$site=(Get-Item -LiteralPath $SitePath).FullName
$actual=@(Get-ChildItem -LiteralPath $site -Recurse -Force -File | ForEach-Object {[IO.Path]::GetRelativePath($site,$_.FullName).Replace('\','/')})
if($actual.Count -ne $assets.Count -or @($actual | Where-Object {$_ -notin $assets}).Count){throw 'Site must contain exactly the allowlisted public files.'}
foreach($asset in $assets){$item=Get-Item -LiteralPath (Join-Path $site $asset);if($item.LinkType -or $item.PSIsContainer){throw 'Public files must be regular files.'}}
$sdkLicense=Join-Path $SdkPath 'LICENSE.txt';$sdkNotice=Join-Path $SdkPath 'NOTICE.txt'
if(-not(Test-Path -LiteralPath $sdkLicense) -or -not(Test-Path -LiteralPath $sdkNotice)){throw 'Verified WebView2 SDK license/notice files are required.'}
New-Item -ItemType Directory -Path $target | Out-Null
Copy-Item -LiteralPath $binary.FullName -Destination (Join-Path $target 'HashPadDesktop.exe')
foreach($asset in $assets){$path=Join-Path (Join-Path $target 'app') $asset;New-Item -ItemType Directory -Path (Split-Path $path -Parent) -Force | Out-Null;Copy-Item -LiteralPath (Join-Path $site $asset) -Destination $path}
Copy-Item -LiteralPath $sdkLicense -Destination (Join-Path $target 'Microsoft-WebView2-LICENSE.txt')
Copy-Item -LiteralPath $sdkNotice -Destination (Join-Path $target 'Microsoft-WebView2-NOTICE.txt')
Copy-Item -LiteralPath (Join-Path $project 'LICENSE') -Destination (Join-Path $target 'LICENSE')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'README.md') -Destination (Join-Path $target 'README.md')
Write-Output "Portable package created without user data: $target"
