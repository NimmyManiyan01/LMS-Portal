# Portable `go-judge` Validation Package (No Credentials)

This package validates a **real** `go-judge` runner at `http://127.0.0.1:5050` on a Windows PC that already has WSL2 and Docker Engine / Docker Desktop running.

No secrets are stored in this folder. You supply `GO_JUDGE_AUTH_TOKEN` at runtime.

## Contents

- `validate-go-judge.ps1` — PowerShell entry point (checks Node/Docker/WSL, validates inputs, runs suite).
- `run-validation.mjs` — Zero-dependency Node.js validation suite (auth, 6 languages, errors, limits, isolation, concurrency, artifact cleanup).
- `docker-compose.go-judge.yml` — Standalone Compose file for building/running `go-judge` with `-no-fallback`.
- `image-context/` — Complete reproducible build context (`Dockerfile.portable`, `mount.yaml`, `.dockerignore`).

## Quick Start (Against an Existing Runner at `http://127.0.0.1:5050`)

1. Copy the `portable-go-judge-validation` folder to the target Windows PC.
2. Open PowerShell in that folder.
3. Provide your existing runner auth token in the current shell session only (never commit it):
   ```powershell
   $env:GO_JUDGE_AUTH_TOKEN = "<your-64-char-runner-token>"
   .\validate-go-judge.ps1 -GoJudgeUrl "http://127.0.0.1:5050"
   ```
   Or pass `-AuthToken` / let the script prompt securely with `Read-Host -AsSecureString`.

## Optional: Build & Start `go-judge` Using This Package

If no runner is currently running on port `5050`:
```powershell
$env:GO_JUDGE_AUTH_TOKEN = -join ((1..32) | ForEach-Object { "{0:x2}" -f (Get-Random -Maximum 256) })
docker compose -f .\docker-compose.go-judge.yml up -d --build
.\validate-go-judge.ps1 -GoJudgeUrl "http://127.0.0.1:5050"
```

To stop and remove the temporary container:
```powershell
docker compose -f .\docker-compose.go-judge.yml down
```

## What Is Verified

1. **Authentication:** unauthenticated `POST /run` → `401`, wrong Bearer token → `401`, valid Bearer token → `200`.
2. **All 6 Languages (real compile & execute):**
   - Python (`3.13.5`) — stdin/stdout and `solve(input)` compatibility
   - C (`GCC 14.2.0`, C11) — compile once + run
   - C++ (`GCC 14.2.0`, C++17) — compile once + run
   - Java (`OpenJDK 21.0.13.1`) — `javac` + `jar` + `java`
   - JavaScript (`Node.js v26.15.1`) — stdin/stdout and `solve(input)` compatibility
   - TypeScript (`5.9.3` / `Node.js v26.15.1`) — `tsc` compile once + run
3. **Failure Mapping:** compilation error, runtime error, `Time Limit Exceeded`, `Memory Limit Exceeded`, `Output Limit Exceeded`.
4. **Sandbox Isolation:** non-root UID (`1536`), cannot read `/etc/passwd`, cannot write to `/usr`, outbound network blocked.
5. **Concurrent Execution:** parallel burst across languages verifying zero cross-talk.
6. **Artifact Cleanup:** verifies `DELETE /file/:id` removes cached compiled artifacts and subsequent `GET /file/:id` returns `404`.
