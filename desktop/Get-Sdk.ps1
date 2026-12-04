#requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference='Stop'
$lock=Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'sdk-lock.json') | ConvertFrom-Json
$target=[IO.Path]::GetFullPath($Destination)
if(Test-Path -LiteralPath $target){throw 'Choose a new SDK destination; existing files are never replaced.'}
New-Item -ItemType Directory -Path $target | Out-Null
$archive=Join-Path $target '.download.nupkg'
Invoke-WebRequest -Uri $lock.url -OutFile $archive
if((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -cne $lock.sha256){throw 'SDK hash mismatch; package was not extracted.'}
& dotnet nuget verify $archive --all
if($LASTEXITCODE -ne 0){throw 'NuGet signature verification failed; package was not extracted.'}
[IO.Compression.ZipFile]::ExtractToDirectory($archive,$target)
Remove-Item -LiteralPath $archive
if(-not(Test-Path -LiteralPath (Join-Path $target 'build/native/include/WebView2.h'))){throw 'Verified SDK is missing the required header.'}
Write-Output "Verified SDK ready: $target"
