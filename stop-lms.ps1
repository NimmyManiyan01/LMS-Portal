[CmdletBinding()]
param([switch]$DownVolumes)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\scripts\portable.ps1"
Import-PortableEnvironment
Assert-LocalDocker
$PidFile = Join-Path $Root '.lms-pids.json'
if (Test-Path -LiteralPath $PidFile) {
    $tracked = Get-Content $PidFile -Raw | ConvertFrom-Json
    if ($tracked.lmsRoot -ne $Root) { throw 'PID file belongs to another checkout.' }
    foreach ($id in $tracked.frontendPid, $tracked.backendPid) {
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$id)"
        if ($proc -and $proc.Name -eq 'node.exe' -and ($proc.CommandLine.Contains((Join-Path $Root 'backend\')) -or $proc.CommandLine.Contains((Join-Path $Root 'frontend\')))) {
            Stop-Process -Id $id
        }
    }
    Remove-Item -LiteralPath $PidFile
}
if ($DownVolumes) { Invoke-PortableCompose down -v }
else { Invoke-PortableCompose stop }
