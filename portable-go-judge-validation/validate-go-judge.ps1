[CmdletBinding()]
param(
  [string]$GoJudgeUrl = "http://127.0.0.1:5050",
  [string]$AuthToken = $env:GO_JUDGE_AUTH_TOKEN,
  [switch]$SkipInfraCheck
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Write-Host "=== SkillMeter Portable go-judge Validation ===" -ForegroundColor Cyan
Write-Host "Target Runner URL: $GoJudgeUrl"

# 1. Dependency checks
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  throw "Node.js 20+ is required on PATH to run validate-go-judge.ps1."
}
$nodeVer = & node -v
Write-Host "Node.js: $nodeVer"

if (-not $SkipInfraCheck) {
  $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
  if ($dockerCmd) {
    Write-Host "Docker: $(& docker --version)"
  } else {
    Write-Warning "Docker CLI not found on PATH (continuing because runner may already be reachable at $GoJudgeUrl)."
  }
  $wslCmd = Get-Command wsl -ErrorAction SilentlyContinue
  if ($wslCmd) {
    Write-Host "WSL: present"
  }
}

# 2. Auth token (never hardcoded)
if ([string]::IsNullOrWhiteSpace($AuthToken)) {
  $secure = Read-Host -Prompt "Enter GO_JUDGE_AUTH_TOKEN (hidden)" -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $AuthToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  }
}

if ([string]::IsNullOrWhiteSpace($AuthToken)) {
  throw "GO_JUDGE_AUTH_TOKEN is required."
}

$env:GO_JUDGE_URL = $GoJudgeUrl.TrimEnd("/")
$env:GO_JUDGE_AUTH_TOKEN = $AuthToken

# 3. Verify image context files exist
$ctx = Join-Path $PSScriptRoot "image-context"
foreach ($f in @("Dockerfile.portable", "mount.yaml", ".dockerignore")) {
  $p = Join-Path $ctx $f
  if (-not (Test-Path -LiteralPath $p)) {
    Write-Warning "Missing image-context file: $f"
  }
}

# 4. Run Node.js validation suite
$suite = Join-Path $PSScriptRoot "run-validation.mjs"
Write-Host "`nRunning 6-language real execution validation suite..." -ForegroundColor Cyan
& node $suite
exit $LASTEXITCODE
