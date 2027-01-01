<#
.SYNOPSIS
    Verifies local LMS prerequisites, configuration, service ports, and safe regression tests.
#>
[CmdletBinding()]
param(
    [switch]$RunTests, [switch]$Static
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Root = $PSScriptRoot
$BackendDir = Join-Path $Root "backend"

. "$PSScriptRoot\scripts\portable.ps1"
Import-PortableEnvironment
if ($Static) {
    Invoke-PortableCompose config --quiet
    Write-Host "Portable environment and Compose configuration valid."
    return
}
Test-PortableInfrastructure

function Check-Port {
    param([int]$Port, [string]$Label)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        if ($iar.AsyncWaitHandle.WaitOne(700, $false)) {
            $client.EndConnect($iar)
            Write-Host "[UP]   $Label (127.0.0.1:$Port)"
            return $true
        }
        Write-Host "[DOWN] $Label (127.0.0.1:$Port)"
        return $false
    } catch {
        Write-Host "[DOWN] $Label (127.0.0.1:$Port)"
        return $false
    } finally {
        $client.Dispose()
    }
}

Write-Host "=== LMS Local Verification ($Root) ==="
Write-Host "Node.js: $(node -v)"
Write-Host "npm:     $(npm -v)"
Write-Host "Backend .env present:  $(Test-Path (Join-Path $BackendDir '.env'))"
Write-Host "Frontend .env present: $(Test-Path (Join-Path $Root 'frontend\.env'))"

Check-Port -Port 27017 -Label "MongoDB (rs0)" | Out-Null
Check-Port -Port 1025  -Label "Mailpit SMTP"  | Out-Null
Check-Port -Port 8025  -Label "Mailpit UI"    | Out-Null
Check-Port -Port 5050  -Label "go-judge"      | Out-Null
Check-Port -Port 5000  -Label "Backend API"   | Out-Null
Check-Port -Port 8443  -Label "Frontend UI"   | Out-Null

if ($RunTests) {
    Write-Host "`n[INFO] Running explicitly selected safe backend tests (no benchmarks)..."
    Push-Location $BackendDir
    try {
        node --test `
            test/finalizeAttempt.test.js `
            test/submissionDeadline.test.js `\
            test/studentEvaluation.test.js `
            test/codingFinalization.test.js `
            test/codingPublication.test.js `
            test/compilerHardening.test.js
    } finally {
        Pop-Location
    }
}
