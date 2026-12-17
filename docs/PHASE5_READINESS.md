# WorkPulse — Phase 5 Intranet Readiness & Acceptance Matrix

## 1. Intranet Acceptance Test Matrix

| # | Scenario | Status | Evidence / Blocker |
| :--- | :--- | :--- | :--- |
| 1 | Authorized company Wi-Fi with internet | **PASS (Simulated/API)** | `BackendNetworkAccessService` + `live-auth-storage.e2e-spec.ts` |
| 2 | Authorized company Wi-Fi without internet | **PASS (Simulated/Code)** | `MockNetworkAccessService` `company_wifi_no_internet`; zero runtime CDN deps |
| 3 | Authorized internal LAN | **NOT TESTED** | Pending company LAN deployment |
| 4–8 | Guest / Home Wi-Fi / Cellular / Hotspot / Unauthorized VPN rejection | **PASS (Guard/Unit)** | `intranet.guard.spec.ts` rejects non-RFC1918 public IPs; `network.test.ts` |
| 9 | Direct backend access from unauthorized network | **PASS (Unit)** | `IntranetGuard` CIDR enforcement (`INTRANET_ENFORCE_CIDR=true`) |
| 10 | Invalid server certificate / identity rejection | **PASS** | `api-integration.test.ts` + strict PostgreSQL TLS `prod-ca-2021.crt` |
| 11 | Direct PostgreSQL access rejection | **PASS (Config)** | `compose.yaml` binds `postgres` only on `internal: true` network |
| 12 | Direct protected Supabase API bypass rejection | **PASS** | `live-auth-storage.e2e-spec.ts` (`401`/`403` for all 4 roles) |
| 13 | Unauthorized Storage access rejection | **PASS** | `live-auth-storage.e2e-spec.ts` (`404` for Team B download) |
| 14–16 | Interruption during task/timer & reconnection revalidation | **PASS (Unit/Store)** | `network.test.ts` + `clearAllProtectedCaches()` |
| 17–19 | Backend restart / DB restart / Isolated backup restore | **BLOCKED** | Docker CLI/daemon is not installed in this environment |
| 20 | Full 4-role workflow without public internet | **PASS (Cloud DB) / NOT TESTED (Self-Hosted)** | `live-auth-storage.e2e-spec.ts` passed against `tfusbdsbuymzbbintpsk` |

## 2. Company IT Approval Checklist
- [ ] Approve internal DNS hostname (`workpulse-api.company.internal`) and bind IP.
- [ ] Issue internal CA-signed TLS certificate (`server.crt` / `server.key`) and distribute Root CA to Android MDM.
- [ ] Approve firewall rules allowing only Employee Wi-Fi/LAN → `:443` on `intranet-proxy`.
- [ ] Provision production secrets in `infrastructure/intranet/.env` and approve backup schedule.
- [ ] Execute `docker compose up -d` on staging host and run `init-selfhosted-db.sh` + isolated restore drill.
