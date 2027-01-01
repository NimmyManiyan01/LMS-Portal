$Root = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $Root 'backend'
$FrontendDir = Join-Path $Root 'frontend'
$BackendEnv = Join-Path $BackendDir '.env'
$FrontendEnv = Join-Path $FrontendDir '.env'

function New-LocalSecret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

function New-PortableEnvironment {
    foreach ($file in @($BackendEnv, $FrontendEnv)) {
        if (Test-Path -LiteralPath $file) { continue }
        $template = [IO.File]::ReadAllText("$file.example")
        $content = [regex]::Replace($template, '__RANDOM__', { New-LocalSecret })
        [IO.File]::WriteAllText($file, $content, [Text.UTF8Encoding]::new($false))
    }
}

function Import-PortableEnvironment {
    # Use the same file for the backend, the Windows readiness probe and Compose.
    foreach ($file in @($BackendEnv, $FrontendEnv)) {
        if (!(Test-Path -LiteralPath $file)) { throw 'Run setup-lms-host.ps1 first.' }
        $lines = [IO.File]::ReadAllLines($file)
        $expected = [IO.File]::ReadAllLines("$file.example")
        $map = @{}
        foreach ($line in $lines) {
            if ($line -match '^\s*(#|$)') { continue }
            if ($line -cnotmatch '^([A-Z_0-9]+)=(.*)$' -or $map.ContainsKey($Matches[1])) {
                throw "Malformed or duplicate environment entry in $file"
            }
            $map[$Matches[1]] = $Matches[2]
        }
        foreach ($line in $expected) {
            if ($line -cnotmatch '^([A-Z_0-9]+)=(.*)$') { continue }
            $name = $Matches[1]
            $pattern = '^' + [regex]::Escape($Matches[2]).Replace('__RANDOM__','[a-f0-9]{64}') + '$'
            if (!$map.ContainsKey($name) -or $map[$name] -cnotmatch $pattern) {
                throw "Incompatible $name in $file. Check the local template. No secrets were replaced."
            }
            [Environment]::SetEnvironmentVariable($name, $map[$name], 'Process')
            $map.Remove($name)
        }
        if ($map.Count) { throw "Unexpected settings in $file. Use only portable template keys." }
    }
    foreach ($name in 'ADMIN_EMAIL','ADMIN_EMAILS','DEMO_ADMIN_EMAIL','DEMO_ADMIN_EMAILS','ADMIN_PASSWORD','DEMO_ADMIN_PASSWORD','NODE_OPTIONS','COMPOSE_FILE','COMPOSE_PROFILES','FIGMA_DEV_SERVER_HOST') {
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
    }
    if ($env:DOCKER_HOST -and $env:DOCKER_HOST -notmatch '^npipe:/{4}\./pipe/') { throw 'Use the local Docker Desktop named pipe.' }
}

function Invoke-PortableCompose {
    & docker compose --project-name lms-share --file (Join-Path $Root 'docker-compose.yml') --env-file $BackendEnv @args
    if ($LASTEXITCODE) { throw 'Portable Compose command failed.' }
}

function Assert-LocalDocker {
    $endpoint = & docker context inspect --format '{{.Endpoints.docker.Host}}'
    if ($LASTEXITCODE -or $endpoint -notmatch '^npipe:/{4}\./pipe/') { throw 'Select a local Windows Docker Desktop context.' }
    Invoke-PortableCompose config --quiet
}

function Start-PortableInfrastructure {
    param([switch]$Build)
    Assert-LocalDocker
    if ($Build) { Invoke-PortableCompose up -d --build }
    else { Invoke-PortableCompose up -d --no-build }
    $env:LMS_APP_PASSWORD = ([uri]$env:MONGODB_URI).UserInfo.Split(':')[1]
    try {
        $ready = $false
        for ($i=0; $i -lt 45; $i++) {
            & docker compose --project-name lms-share --file (Join-Path $Root 'docker-compose.yml') --env-file $BackendEnv exec -T -e LMS_APP_PASSWORD mongo mongosh --quiet --host 127.0.0.1 --file /bootstrap/mongo-init.js *> $null
            if ($LASTEXITCODE -eq 0) { $ready = $true; break }
            Start-Sleep -Seconds 2
        }
        if (!$ready) { throw 'MongoDB rs0 initialization failed. Inspect the local mongo logs.' }
    } finally { Remove-Item Env:LMS_APP_PASSWORD -ErrorAction SilentlyContinue }
    Test-PortableInfrastructure
}

function Test-PortableInfrastructure {
    & node (Join-Path $Root 'scripts\ready.cjs')
    if ($LASTEXITCODE) { throw 'Infrastructure readiness failed. Application startup blocked.' }
}
