# WorkPulse — Phase 4.4 Internal Release Readiness & Coverage Report

## 1. Dedicated Least-Privileged Database Runtime Architecture
- **Runtime Login (`backend/.env`):** `workpulse_runtime.tfusbdsbuymzbbintpsk` (`NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT`, `NOBYPASSRLS`).
- **Migration/Admin Login:** `postgres.tfusbdsbuymzbbintpsk` (used strictly for migrations/provisioning, never in runtime `backend/.env`).
- **Transaction-Scoped RLS:** `DatabaseService.withActorTransaction()` executes `SET LOCAL ROLE workpulse_app` + `set_config('app.current_org_id'|'app.current_profile_id'|'app.current_role', ..., true)`.
- **Fail-Closed Identity Lookup:** `auth_lookup_profile(uuid, text)` (`SECURITY DEFINER SET search_path = public`, granted only to `workpulse_runtime`) resolves actor identity after Supabase JWT verification; direct queries without actor context return `0` rows.
- **Strict TLS:** `DATABASE_SSL=true`, `DATABASE_SSL_REJECT_UNAUTHORIZED=true`, `DATABASE_SSL_CA_PATH=./certs/prod-ca-2021.crt`.

## 2. Screen-to-API Read & Write Coverage Matrix (`EXPO_PUBLIC_USE_BACKEND_API=true`)

| Capability | Read Endpoint | Write Endpoint | Store / Hook Binding | Status |
| :--- | :--- | :--- | :--- | :--- |
| Intranet Verification | `GET /network/verify` | — | `BackendNetworkAccessService` | **PASS** |
| Auth & Session | `GET /auth/me` | `POST /auth/login`, `/auth/refresh`, `/auth/logout` | `authApi.ts`, `(auth)/login.tsx` | **PASS** |
| Dashboards (All 4 Roles) | `GET /analytics/overview`, `/tasks`, `/teams`, `/projects`, `/strategic-approvals` | `POST /strategic-approvals/:id/decide` | `backendSync.ts`, `useAppStore.ts` | **PASS** |
| Task Create / Edit / Archive | `GET /tasks`, `/tasks/:id` | `POST /tasks`, `PATCH /tasks/:id` | `useAppStore.ts` (`dispatchBackendWrite`) | **PASS** |
| Lifecycle / Review / Rework | `GET /tasks` | `POST /tasks/:id/transition` | `useAppStore.ts` + `useWorkPulseApi.ts` | **PASS** |
| Reassign / Comments / Work Logs | `GET /tasks/:id` | `POST /tasks/:id/assign`, `/comments`, `/work-logs` | `useAppStore.ts` | **PASS** |
| Work Timer | `GET /work-logs/timer/active` | `POST /work-logs/timer/start`, `/stop` | `useAppStore.ts` | **PASS** |
| Teams & Transfers | `GET /teams`, `/users` | `POST /teams`, `/teams/:id/members`, `/teams/transfer` | `useAppStore.ts` | **PASS** |
| Notifications | `GET /notifications` | `PATCH /notifications/:id/read`, `POST /notifications/read-all` | `useAppStore.ts` | **PASS** |
| Weekly Reports & CSV | `GET /reports/weekly`, `/reports/export/csv` | `POST /reports/weekly` | `useAppStore.ts` | **PASS** |
| Private Attachments | `GET /attachments/:id/download` | `POST /attachments/upload`, `DELETE /attachments/:id` | `AttachmentsController` (streamed) | **PASS** |

## 3. Internal Release Configuration (`eas.json`)
- Added [eas.json](file:///c:/Users/Kathik/Downloads/WorkPulse/eas.json) with `development`, `internal-preview` (internal APK distribution), and `production` profiles.
- `internal-preview` and `production` set `EXPO_PUBLIC_USE_BACKEND_API=true` and `EXPO_PUBLIC_ALLOW_NETWORK_SIMULATOR=false` (hiding demo login and simulator UI).
- No EAS build or APK generation was executed without explicit user approval.

## 4. Native Android Verification Status & Manual Checklist
- **Status:** `BLOCKED` in this environment (`adb` and Android emulator tooling are not installed).
- **Manual Device Acceptance Steps:**
  1. Start NestJS backend: `cd backend; npm run start:dev`
  2. Configure `EXPO_PUBLIC_USE_BACKEND_API=true` and `EXPO_PUBLIC_API_URL=http://<LAN_IP>:3001/api/v1` (dev LAN only) or internal HTTPS URL.
  3. Run `npx expo start` and open on Android device via Expo Go or Development Build.
  4. Verify splash → network verify → real login for all 4 roles → task create/edit/transition → timer start/stop → dark mode → logout.
