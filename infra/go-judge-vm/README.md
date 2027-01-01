# Azure Dedicated Linux VM Deployment Plan — `go-judge` Compiler Runner

**No resources are created automatically.** Review and approve cost/configuration before running.

## Verified Existing Azure Environment (`KaizentrixProduction` / `kgs-lms-prod-rg`)

- **App Service:** `kgs-lms-backend` (`app,linux`, `NODE|24-lts`, Central India, Running)
- **App Service Plan:** `ASP-kgslmsprodrg-abb3` (**Basic `B1`**, Linux, capacity `1`) — already supports Regional VNet Integration (no plan upgrade required for connectivity!).
- **VNet:** `kgs-lms-vnet` (`10.0.0.0/16`)
  - `default`: `10.0.0.0/24`
  - `kgs-lms-backend-subnet`: `10.0.1.0/24` (delegated to `Microsoft.Web/serverFarms`)
- **Existing VNet Integration:** `kgs-lms-backend` is **already connected** to `kgs-lms-backend-subnet` (`10.0.1.0/24`).

## Target Private Architecture

1. New subnet `kgs-lms-compiler-subnet` (`10.0.2.0/24`) inside `kgs-lms-vnet`.
2. NSG `nsg-kgs-compiler`:
   - Allow inbound TCP `443` (HTTPS TLS proxy → `127.0.0.1:5050` `go-judge`) **ONLY** from `10.0.1.0/24` (`kgs-lms-backend-subnet`).
   - Deny all other inbound traffic on `443` and `5050`.
   - No public IP attached to the compiler VM.
3. Dedicated Linux VM `vm-kgs-compiler` (`Ubuntu2404`, **`Standard_D4s_v5`** recommended for 4 vCPU / 16 GB RAM, or `Standard_D2s_v5` for pilot) in `centralindia`.
4. `go-judge` container built from `go-judge-poc/build/image-context/` (`Dockerfile.portable` + `mount.yaml`) with `-no-fallback`, `-auth-token`, `restart: unless-stopped`, bound to `127.0.0.1:5050`.
5. Internal TLS reverse proxy (Caddy/nginx) terminating HTTPS on `443` with a trusted private/internal CA cert (preserving strict `https:` validation in `goJudgeAdapter.js`).
6. App Service settings on `kgs-lms-backend`:
   - `GO_JUDGE_URL=https://<compiler-vm-private-ip>` (strict HTTPS!)
   - `GO_JUDGE_AUTH_TOKEN=<64-hex-random-secret>`
   - `GO_JUDGE_MAX_CONCURRENCY=4`
   - `GO_JUDGE_MAX_QUEUE=32`

## Verified Azure SKU Selection (`centralindia`, `KaizentrixProduction`)

- **`Standard_D2as_v5`:** Restricted (`NotAvailableForSubscription`) in `centralindia`.
- **`Standard_D2s_v5` (Selected):** **Available — zero restrictions** across zones `1`, `2`, `3`.
  - Live retail price: **`$0.101/hr`** (Linux, Pay-As-You-Go)
  - 24×7 (730h/mo): **`$73.73/mo`** + `~$5/mo` 64 GB Standard SSD OS disk = **`~$78.73/mo`**
  - Scheduled (200 exam hrs/mo): **`$20.20/mo`** + `~$5/mo` disk = **`~$25.20/mo`**

## Estimated Monthly Cost (`centralindia`, Pay-As-You-Go)

| Component | Pilot (`Standard_D2s_v5`) | Production Rec. (`Standard_D4s_v5`) | High Scale (`Standard_D8s_v5`) |
| --- | --- | --- | --- |
| Linux VM (2/4/8 vCPU, 8/16/32 GB RAM) | ~$80–$90 | ~$155–$175 | ~$310–$350 |
| 64 GB Standard SSD OS Disk | ~$5 | ~$5 | ~$5 |
| VNet / NSG / Private Traffic | ~$0–$5 | ~$0–$5 | ~$5–$10 |
| App Service Plan upgrade (`B1` already VNet-integrated) | $0 required | $0 required | Optional `P1v3` for high API scale |
| **Total Incremental Compiler Infra** | **~$85–$100/mo** | **~$160–$185/mo** | **~$320–$365/mo** |
| **Est. Concurrent Coding Candidates** | ~25–50 | ~75–150 | ~200–350 |

*(Excludes Reserved Instance / Savings Plan discounts. Confirm final regional SKU pricing in Azure Portal before provisioning.)*

## Rollback

- Remove the VM and compiler subnet/NSG with `rollback.ps1` (never touches `kgs-lms-backend`, `kgs-lms-frontend`, or MongoDB).
- Clear `GO_JUDGE_URL` / `GO_JUDGE_AUTH_TOKEN` on `kgs-lms-backend` so coding submissions fail safely with HTTP `503` without corrupting candidate answers.
