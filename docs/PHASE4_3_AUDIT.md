# WorkPulse — Phase 4.3 Functional Audit, Route Inventory & UAT Matrix

## 1. Phase 4.2 Completion Gate Status

| Gate Requirement | Status | Evidence / Blocker |
| :--- | :--- | :--- |
| Supabase PostgreSQL schema & RLS migrations applied | **PASS** | 6 migrations + seed applied to `tfusbdsbuymzbbintpsk` (27 tables, 76 FKs, 60 indexes, 33 RLS policies, `FORCE ROW LEVEL SECURITY`) |
| Least-privileged runtime role (`workpulse_app`) | **PASS** | Verified via `SET LOCAL ROLE workpulse_app`: `rolsuper=false`, `rolbypassrls=false`, `auth.users` denied |
| Direct PostgREST Data API bypass prevention | **PASS** | `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated`; unauthenticated REST `/rest/v1/tasks` returns `401` |
| Real database & multi-user workflow E2E tests | **PASS (DB live, Auth mocked)** | `test/real-db.e2e-spec.ts` `10/10` passed against `tfusbdsbuymzbbintpsk` |
| Real Supabase Auth integration & employee Auth identities | **PASS** | `provision-auth-users.js` created/linked `14/14` active profiles in `auth.users`; `live-auth-storage.e2e-spec.ts` verified login, `/auth/me`, `/auth/refresh` |
| Private attachment authorization | **PASS** | Bucket `workpulse-attachments` (`public=false`) + `202612140007_tighten_task_child_rls.sql`; verified upload, Team A download (`200`), Team B rejection (`404`) |
| Strict PostgreSQL TLS CA verification | **PASS** | Mounted `backend/certs/prod-ca-2021.crt` with `DATABASE_SSL=true` and `DATABASE_SSL_REJECT_UNAUTHORIZED=true`; verified against `tfusbdsbuymzbbintpsk` |

---

## 2. Complete Expo Router Route Inventory (36 Route Files)

| Route | Roles | Guarded By | Purpose |
| :--- | :--- | :--- | :--- |
| `/` (`index.tsx`) | Public / Entry | `evaluateRouteAccess` | Initial redirect to `(network)/verify`, `(auth)/welcome`, or role home |
| `/(network)/verify` | Public | `NetworkAccessProvider` | Intranet verification, retry, and dev-only simulator |
| `/(auth)/welcome` | Unauthenticated | `NetworkAccessGuard` | Enterprise onboarding entry |
| `/(auth)/login` | Unauthenticated | `NetworkAccessGuard` | Real backend login (`EXPO_PUBLIC_USE_BACKEND_API=true`) or isolated dev demo login |
| `/(cto)` (`index`, `teams`, `tasks`, `reports`, `profile`) | `cto` | `Network + Auth + Role` | Executive command center, company teams, tasks, reports, settings |
| `/(manager)` (`index`, `my-work`, `teams`, `reports`, `profile`) | `manager` | `Network + Auth + Role` | Management workspace, My Work, managed teams, reports, settings |
| `/(team-lead)` (`index`, `tasks`, `team`, `reviews`, `profile`) | `team_lead` | `Network + Auth + Role` | Team execution workspace, tasks, team directory, review queue, settings |
| `/(member)` (`index`, `my-tasks`, `create`, `calendar`, `profile`) | `member` | `Network + Auth + Role` | Focus dashboard, personal/team tasks, task creation, calendar, settings |
| `/task/create` | All authenticated | `Network + Auth` | Structured task creation with validation & workload simulation |
| `/task/[id]` | Authorized task viewers | `Network + Auth + RBAC` | Overview, Tree & Dependencies, Work & Chat, History |
| `/team/[id]` | Authorized team viewers | `Network + Auth + RBAC` | Team workspace, members, workload, add/transfer |
| `/employee/[id]` | Authorized viewers | `Network + Auth + RBAC` | Employee profile, skills, availability, capacity, task history |
| `/notifications` | All authenticated | `Network + Auth` | Scoped notifications with read/mark-all-read |

---

## 3. Mathematical & Workload Calculation Audit

| Metric | Definition | Double-Count Guard | Verified |
| :--- | :--- | :--- | :--- |
| Completion Rate | `completed / countable_tasks` | Excludes `cancelled`, `archived`, and parent tasks with child subtasks | Yes (`analyticsEngine.ts` & `AnalyticsService`) |
| On-Time Delivery Rate | `completed_on_or_before_due_date / completed_with_due_date` | Separate numerator/denominator from completion rate | Yes |
| Distinct Attention Tasks | `COUNT(DISTINCT id) WHERE blocked OR (not completed AND overdue)` | Blocked+overdue task counted once | Yes |
| Employee Utilization | `allocated_remaining_minutes / MAX(1, weekly_capacity_minutes - planned_leave_minutes)` | Integer minutes in DB; finite validation (`NaN`/`Infinity` rejected) | Yes |
| Reopened Progress | `revisedProgress` or `checklistDone / checklistTotal` | Never uses arbitrary `75%`; flags reassessment if unknown | Yes |

---

## 4. User Acceptance Test (UAT) Matrix

| ID | Module | Role | Expected Result | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| UAT-01 | Intranet Verify | Public | `/api/v1/network/verify` returns `AUTHORIZED_NETWORK` with live DB | **PASS** | `real-db.e2e-spec.ts` |
| UAT-02 | Role Isolation | Member | Member sees only 1 assigned team; CTO sees >= 6 teams | **PASS** | `real-db.e2e-spec.ts` |
| UAT-03 | Cross-Manager Guard | Manager | Manager 1 rejected (`403`) modifying Manager 2's team | **PASS** | `real-db.e2e-spec.ts` |
| UAT-04 | Multi-User Delegation | CTO/Lead/Member | Parent -> Subtask -> Timer -> Review -> Rework -> Approve -> Report | **PASS** | `real-db.e2e-spec.ts` |
| UAT-05 | Self-Approval Block | Member | Member cannot approve own `in_review` task (`403`) | **PASS** | `real-db.e2e-spec.ts` |
| UAT-06 | Team B Isolation | Member B | Team B member receives `404` on Team A task | **PASS** | `real-db.e2e-spec.ts` |
| UAT-07 | Concurrency & Idempotency | CTO/Member | Duplicate `Idempotency-Key` returns same task; stale `version` returns `409`; 5 concurrent `next_task_code()` unique | **PASS** | `real-db.e2e-spec.ts` |
| UAT-08 | Live Supabase Auth Login | All 4 Roles | Real `POST /api/v1/auth/login`, `/auth/me`, `/auth/refresh` & invalid password `401` | **PASS** | `live-auth-storage.e2e-spec.ts` |
| UAT-09 | Private Storage Signed URLs | Member/Lead | Upload & cross-team Team B download rejection (`404`) via Supabase Storage | **PASS** | `live-auth-storage.e2e-spec.ts` |
| UAT-10 | Native Android Device | All | Emulator/device runtime check (`adb`) | **BLOCKED** | No `adb` / Android emulator available in this environment |

---

## 5. Internal Release Readiness Checklist

- [x] App name (`WorkPulse`), slug (`workpulse`), scheme (`workpulse`), `expo-secure-store` plugin configured in `app.json`.
- [x] Demo account UI and mock fallback isolated behind `!isBackendApiEnabled()` (`EXPO_PUBLIC_USE_BACKEND_API=true` hides demo switcher).
- [x] `backend/.env` excluded in `.gitignore`; zero secrets committed.
- [ ] Populate `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env` and run `node backend/scripts/provision-auth-users.js`.
- [ ] Mount `prod-ca-2021.crt` and set `DATABASE_SSL_REJECT_UNAUTHORIZED=true` for production TLS.
- [ ] Run native Android acceptance test on physical device or emulator before EAS internal APK build.
