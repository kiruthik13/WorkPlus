# WorkPulse — Screen-to-API Coverage, Known Issues & Security Acceptance

## 1. Screen-to-API Coverage
- All 36 core Expo Router screens + 4 Administration screens (`40` total routes) hydrate from PostgreSQL via [backendSync.ts](file:///c:/Users/Kathik/Downloads/WorkPulse/src/services/api/backendSync.ts) and [adminApi.ts](file:///c:/Users/Kathik/Downloads/WorkPulse/src/services/api/adminApi.ts) when `EXPO_PUBLIC_USE_BACKEND_API=true`.
- All write mutations (`createTask`, `updateTask`, `transitionTaskStatus`, `reassignTask`, `addWorkLog`, `addTaskComment`, `archiveTask`, `startTimer`, `pauseTimer`, `resumeTimer`, `stopAndLogTimer`, `createTeam`, `addMembersToTeam`, `transferEmployeeTeam`, `decideStrategicApproval`, `markNotificationRead`, `markAllNotificationsRead`, `saveWeeklyReport`, `provisionEmployeeApi`, `deactivateEmployeeApi`, `activateEmployeeApi`, `updateOrganizationSettingsApi`) call real NestJS endpoints with zero silent mock fallback.

## 2. Security Acceptance Summary
- **Runtime DB Role:** `workpulse_runtime` (`NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOINHERIT`, `NOBYPASSRLS`) + `SET LOCAL ROLE workpulse_app` inside `withActorTransaction()`.
- **Strict TLS:** `prod-ca-2021.crt` mounted; `DATABASE_SSL_REJECT_UNAUTHORIZED=true`.
- **Direct Data API Bypass:** Revoked from `anon`/`authenticated`; verified `401`/`403` across all 4 roles.
- **Private Storage:** Streamed through NestJS (`upload`, `download`, `delete`) with MIME/size validation and RLS isolation.

## 3. Known Limitations & Blockers
1. **Native Android Runtime:** Not executed (`adb`/Android SDK unavailable on host).
2. **Docker / Self-Hosted Supabase Runtime:** Not executed (`docker` unavailable on host).
3. **Web Session Storage:** `tokenStorage.ts` uses `SecureStore` on native iOS/Android and `sessionStorage` on web (intended for dev/preview; production web requires server-mediated HttpOnly cookies or disabling web).
