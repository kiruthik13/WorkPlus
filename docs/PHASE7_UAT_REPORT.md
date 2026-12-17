# WorkPulse — Phase 7 User Acceptance Test (UAT) Report

## 1. Functional & Security UAT Matrix

| ID | Category | Role | Scenario | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| UAT-F01 | Auth & Session | All 4 | Real Supabase Auth login, `/auth/me`, `/auth/refresh`, invalid `401` | **PASS** | `live-auth-storage.e2e-spec.ts` |
| UAT-F02 | Delegation | CTO→Lead→Member | Parent task → Subtask → Progress PATCH → Timer start/pause/resume/stop → Rework → Approve → Report | **PASS** | `live-auth-storage.e2e-spec.ts` |
| UAT-F03 | Team Isolation | Member B | Cross-team task & attachment direct UUID requests rejected (`404`) | **PASS** | `real-db.e2e-spec.ts`, `live-auth-storage.e2e-spec.ts` |
| UAT-F04 | Manager Scope | Manager 1 | Company-wide read allowed; unrelated Manager team mutation rejected (`403`) | **PASS** | `real-db.e2e-spec.ts` |
| UAT-A01 | Admin Onboarding | CTO / Member | CTO provisions new employee (`201`), duplicate rejected (`409`), Member rejected (`403`) | **PASS** | `phase6-admin.e2e-spec.ts` |
| UAT-A02 | Deactivation | CTO / Member | Deactivated employee's existing valid JWT immediately rejected (`401`) | **PASS** | `phase6-admin.e2e-spec.ts` |
| UAT-A03 | Audit & Settings | CTO / Member | Audit log & company settings enforced; Member rejected (`403`) | **PASS** | `phase6-admin.e2e-spec.ts` |
| UAT-S01 | Direct DB Bypass | All 4 | Direct PostgREST `/rest/v1/*` reads & writes denied (`401`/`403`) | **PASS** | `live-auth-storage.e2e-spec.ts` |
| UAT-S02 | Runtime DB Role | System | `workpulse_runtime` + `SET LOCAL ROLE workpulse_app` + `prod-ca-2021.crt` strict TLS | **PASS** | `real-db.e2e-spec.ts` |
| UAT-N01 | Native Android | All | Physical Android device / emulator runtime verification | **BLOCKED** | `java`, `adb`, `emulator`, `ANDROID_HOME` not installed |
| UAT-I01 | Docker Staging | IT / Ops | Self-hosted Supabase + Nginx TLS Compose runtime check | **BLOCKED** | `docker` CLI/daemon not installed |
| UAT-I02 | Company Wi-Fi | IT / Ops | Physical company VLAN, internal DNS & MDM CA verification | **NOT TESTED** | Pending company IT staging host |
