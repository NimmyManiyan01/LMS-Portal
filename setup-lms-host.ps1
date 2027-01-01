[CmdletBinding()]
param([switch]$SkipDockerBuild, [switch]$SkipNpmInstall, [switch]$PrepareOnly)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\scripts\portable.ps1"

New-PortableEnvironment
if ($PrepareOnly) {
    Import-PortableEnvironment
    Write-Host 'Local environment validated. No installation or services started.'
    return
}
if (!$SkipNpmInstall) {
    foreach ($dir in $BackendDir, $FrontendDir) {
        Push-Location $dir
        try {
            & npm.cmd ci --no-audit --no-fund
            if ($LASTEXITCODE) { throw "npm ci failed in $dir" }
        } finally { Pop-Location }
    }
}
Import-PortableEnvironment
Start-PortableInfrastructure -Build:(!$SkipDockerBuild)
Write-Host 'Infrastructure ready. Run .\start-lms.ps1.'
