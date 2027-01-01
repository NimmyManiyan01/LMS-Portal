[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\scripts\portable.ps1"
$PidFile = Join-Path $Root '.lms-pids.json'
$LogsDir = Join-Path $Root '.lms-logs'
Import-PortableEnvironment
foreach ($port in 5000,8443) {
    $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    if ($listeners | Where-Object { $_.Port -eq $port }) { throw "Port $port in use. Refusing to reuse an unknown service." }
}
Start-PortableInfrastructure
New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null

function Start-LocalNode {
    param($Name, $Directory, $Entry)
    $path = Join-Path $Directory $Entry
    if (!(Test-Path -LiteralPath $path)) { throw "Missing $Entry. Run setup first." }
    Start-Process -FilePath 'node.exe' -ArgumentList ('"' + $path + '"') -WorkingDirectory $Directory -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $LogsDir "$Name.out.log") `
        -RedirectStandardError (Join-Path $LogsDir "$Name.err.log")
}

function Wait-LocalHttp {
    param($Process, $Uri, [switch]$Backend)
    for ($i=0; $i -lt 45; $i++) {
        if ($Process.HasExited) { throw "Process exited. Check $LogsDir." }
        try {
            $response = Invoke-WebRequest -UseBasicParsing -Uri $Uri -MaximumRedirection 0 -TimeoutSec 2
            if ($response.StatusCode -eq 200) {
                if (!$Backend) { return }
                $health = $response.Content | ConvertFrom-Json
                if ($health.ok -and $health.checks.database -eq 'up') { return }
            }
        } catch { }
        Start-Sleep -Seconds 1
    }
    throw "Not ready: $Uri"
}

$bp = $null
$fp = $null
try {
    $bp = Start-LocalNode backend $BackendDir 'server.js'
    Wait-LocalHttp $bp 'http://127.0.0.1:5000/api/health' -Backend
    foreach ($line in [IO.File]::ReadAllLines($BackendEnv)) {
        if ($line -match '^([A-Z_0-9]+)=') { [Environment]::SetEnvironmentVariable($Matches[1], $null, 'Process') }
    }
    $env:PORT = '8443'
    $fp = Start-LocalNode frontend $FrontendDir 'node_modules\vite\bin\vite.js'
    Wait-LocalHttp $fp 'http://127.0.0.1:8443/'
    @{lmsRoot=$Root; backendPid=$bp.Id; frontendPid=$fp.Id} | ConvertTo-Json | Set-Content $PidFile -Encoding UTF8
} catch {
    foreach ($p in $fp, $bp) { if ($p -and !$p.HasExited) { $p.Kill() } }
    throw
}
Write-Host 'LMS ready at http://127.0.0.1:8443/'
