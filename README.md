# WorkPulse — Enterprise Decision Intelligence & Task Orchestration

> **WorkPulse — Don't just track work. Predict delivery risks, understand bottlenecks and make better decisions.**

WorkPulse is a mobile-first **Expo React Native (SDK 58) + NestJS Modular Monolith + Supabase PostgreSQL** enterprise task orchestration, predictive delivery intelligence, hierarchical delegation, and workload optimization platform.

---

## 1. Operating Modes

- **Backend API Mode (`EXPO_PUBLIC_USE_BACKEND_API=true`):** Authoritative full-stack mode backed by the **NestJS REST API** (`/api/v1`), **Supabase Auth**, **PostgreSQL with RLS** (27 business tables, 33 RLS policies), and **backend-streamed private Supabase Storage**. No silent mock fallback occurs in this mode.
- **Demo Prototype Mode (`EXPO_PUBLIC_USE_BACKEND_API=false`):** Development-only offline mode using synthetic mock data and local AsyncStorage persistence.

---

## 2. End-to-End System Architecture

```text
Expo React Native App (SDK 58 / React Native 0.88.2 / TypeScript strict)
  │  • Expo Router (src/app/) with role-scoped tabs & route guards
  │  • Zustand (UI/local state) + TanStack React Query / API Client
  │  • Expo SecureStore (native JWT token storage)
  │  • NetworkAccessGuard (intranet verification gate)
  ▼
Authorized Company Network (Wi-Fi / LAN / Intranet)
  ▼
NestJS Modular Monolith Backend (/api/v1)
  │  • Global Guards: IntranetGuard → RateLimitGuard → JwtAuthGuard → RolesGuard
  │  • Modules: auth, users, teams, projects, tasks, workload, analytics,
  │             reports, work-logs, attachments, notifications, audit,
  │             organizations, network, intelligence
  ▼
Supabase PostgreSQL + Auth + Private Storage
  • Dedicated runtime login (`workpulse_runtime`)
  • Per-transaction `SET LOCAL ROLE workpulse_app` + actor context
  • Strict PostgreSQL TLS CA verification (`backend/certs/prod-ca-2021.crt`)
  • 27 business tables with 33 RLS policies
  • Private `workpulse-attachments` bucket (streamed via NestJS, no public URLs)
```

---

## 3. WorkPulse V4 Decision Intelligence (`backend/src/modules/intelligence/`)

All V4 intelligence is **deterministic, rule-based, explainable, and computed server-side** from authorized PostgreSQL records with zero external AI APIs:

1. **Intelligent Action Center (`GET /api/v1/intelligence/actions`):** Deduplicated, severity-ranked (`critical | high | medium | low`) recommendations for overdue deliverables, capacity shortages, blocking dependencies, pending reviews, rework, unassigned critical tasks, and strategic approvals — with permission-gated actions.
2. **Delivery Forecast & Delay Risk (`GET /api/v1/intelligence/delivery-risks`, `GET /api/v1/intelligence/tasks/:id/forecast`):** Evaluates remaining effort vs. working-day capacity (accounting for competing tasks, leave, and unmet dependencies). Categorizes into `On Track`, `Attention Required`, `At Risk`, `Blocked`, `Overdue`, or `Insufficient Data` without double-counting parent/subtask effort.
3. **What-If Assignment Simulator (`POST /api/v1/intelligence/assignment-simulation`):** Read-only simulation comparing eligible employees' before/after utilization, skill match, and deadline feasibility (subtracting current allocation when reassigning).
4. **Bottleneck Impact Map (`GET /api/v1/intelligence/tasks/:id/dependency-impact`):** Cycle-safe BFS traversal distinguishing direct vs. indirect downstream impact, with cross-team masking (`External Team Dependency`).
5. **Hierarchical Delegation Trace (`GET /api/v1/intelligence/tasks/:id/delegation-trace`):** Traces `CTO → Manager → Team Lead → Team Member` execution with effort-weighted progress aggregation.
6. **Review & Rework Intelligence (`GET /api/v1/intelligence/review-insights`):** Tracks pending queue wait times (avg/median/oldest), completed review turnaround, rework cycles, and first-pass approval rate over the reviewed task cohort (`N/A` when denominator is zero).
7. **Daily Focus Planner, Daily Work Brief & EOD Summary (`GET /api/v1/intelligence/focus-plan`, `/daily-brief`, `/daily-summary`):** Personalized priority blocks, morning role briefs, and server-authoritative end-of-day report drafts.
8. **Estimated vs Actual Effort (`GET /api/v1/intelligence/effort-analysis`):** Compares completed task estimates against logged `work_logs`.
9. **Task Handover Preview (`POST /api/v1/intelligence/handover-preview`):** Read-only handover scope, active timer check, and replacement recommendations for CTO/Manager.

---

## 4. Key Recent Features (Enterprise Live Mode)

- **Real-Time Work Timers & Auto-Log:** Persistent server-authoritative timers (`start`, `pause`, `resume`, `stop`), real-time senior visibility via `LiveWorkingNowCard` (`GET /api/v1/work-logs/timer/team-active`), and automatic timer stop + `work_logs` recording when a task transitions to `in_review` or `completed`.
- **Weekly Worked Hours & Login Activity Log:** Tracks Mon–Sun worked hours + active live timer (`Worked This Week: Xh Ym / {cap}h`), `last_login_at` (via `public.record_profile_login` + `USER_LOGIN` audit logs), recent work logs, and recent logins inside `EmployeeActivityCard`. Authorized seniors (CTO / Manager / Team Lead for own team) can edit weekly capacity hours (`1–168h`).
- **Task Progress & Subtask Rollup:** Submitting a task for review sets `progress_percent` from checklist completion ratio (or `100%` if no checklist items exist); completing sets `100%`. Parent tasks auto-roll up `ROUND(AVG(progress_percent))` from non-archived child subtasks in the same DB transaction.
- **Hierarchical Onboarding & Projects:** `CTO` provisions Managers only; `Manager` provisions Team Leads & Members; `Team Lead` can also add Members to their own led team. Supports multi-member projects (`PATCH /api/v1/projects/:id/members`), member self-subtasks, 2-time email change limit (`POST /api/v1/users/me/change-email`), and 4-level organization hierarchy drill-down.
- **Responsive Mobile & Desktop Web UI:** Clean mobile-first layout with centered desktop web SaaS auth cards (`maxWidth: 460/520`), desktop web modal sizing, custom brand pill toggle, and production-ready copy (no simulated/prototype labels in live UI).

---

## 5. Verified API Endpoints Summary

- **Network & Health:** `GET /api/v1/network/verify`, `GET /api/v1/network/health`
- **Authentication:** `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/logout`
- **Users & Activity:** `GET /api/v1/users`, `GET /api/v1/users/:id`, `GET /api/v1/users/:id/activity`, `POST /api/v1/users/provision` (CTO → `manager`; Manager → `team_lead`/`member`; Team Lead → `member` in own team; requires 8-digit Work ID `^[0-9]{8}$`), `PATCH /api/v1/users/:id` (weekly capacity edit `1–168h` for CTO/Manager/own-team TL), `POST /api/v1/users/me/change-email` (max 2 changes), `POST /api/v1/users/:id/deactivate`, `POST /api/v1/users/:id/activate`, `POST /api/v1/users/:id/revoke-sessions`
- **Projects & Teams:** `POST /api/v1/projects`, `PATCH /api/v1/projects/:id/members`
- **Tasks & Reviews:** `GET /api/v1/tasks`, `POST /api/v1/tasks`, `PATCH /api/v1/tasks/:id`, `POST /api/v1/tasks/:id/transition` (auto-stops active timer & rolls up parent progress), `POST /api/v1/tasks/:id/assign`, `POST /api/v1/tasks/:id/review`, `POST /api/v1/tasks/:id/comments`, `POST /api/v1/tasks/:id/work-logs`
- **Work Timers:** `GET /api/v1/work-logs/timer/active`, `GET /api/v1/work-logs/timer/team-active` (includes `week_logged_minutes` & `weekly_capacity_minutes`), `POST /api/v1/work-logs/timer/start`, `POST /api/v1/work-logs/timer/pause`, `POST /api/v1/work-logs/timer/resume`, `POST /api/v1/work-logs/timer/stop`
- **Attachments (Private Storage):** `POST /api/v1/attachments` (JSON body with `taskId`, `fileName`, `contentType`, `contentBase64`, `sizeBytes`, `attachmentType`, `description`), `GET /api/v1/attachments/:id/download`, `DELETE /api/v1/attachments/:id`
- **Intelligence (V4):** `GET /api/v1/intelligence/dashboard`, `/actions`, `/delivery-risks`, `/tasks/:id/forecast`, `POST /api/v1/intelligence/assignment-simulation`, `GET /api/v1/intelligence/tasks/:id/dependency-impact`, `/tasks/:id/delegation-trace`, `/review-insights`, `/focus-plan`, `/daily-brief`, `/daily-summary`, `/effort-analysis`, `POST /api/v1/intelligence/handover-preview`

---

## 6. Environment & Deployment Configurations

### A. Local Development (Windows PowerShell)
1. Configure `backend/.env` with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` (`workpulse_runtime`), and `DATABASE_SSL_CA_PATH=certs/prod-ca-2021.crt`.
2. Start Backend:
   ```powershell
   cd backend
   npm install
   npm run start:dev
   ```
3. Configure `.env.local` in repository root:
   ```env
   EXPO_PUBLIC_USE_BACKEND_API=true
   EXPO_PUBLIC_ALLOW_NETWORK_SIMULATOR=false
   EXPO_PUBLIC_API_URL=http://<LAN-IP>:3001/api/v1
   ```
4. Start Expo:
   ```powershell
   npm install
   npx expo start --lan --clear
   ```

### B. Hosted Testing (Railway)
- Live backend deployed from `backend/` at **`https://workplus-production.up.railway.app/api/v1`** (health: `/api/v1/network/health`).
- Configure `NODE_ENV=development` (or staging), strict TLS CA path, and HTTPS URL in `EXPO_PUBLIC_API_URL` and `eas.json`.

### C. Company Intranet Staging
- Self-hosted Docker Compose Supabase + internal Nginx TLS + internal NestJS backend (see [infrastructure/README.md](infrastructure/README.md)). Currently **pending Docker runtime verification** on host.

### D. Approved Production Deployment
- Requires explicit IT/management approval, internal DNS + trusted TLS certificates, `NODE_ENV=production` (which enforces explicit `initialPassword` on provisioning and disables all demo/simulator bypasses), and completed native Android physical device acceptance.

---

## 7. Synthetic Test Accounts & Verification

20 Indian-style synthetic development accounts (`WP-001`..`WP-110`) are documented in [docs/TEST_USERS.md](docs/TEST_USERS.md). Newly provisioned employees use an 8-digit numeric **Work ID (Bio ID)** (`^[0-9]{8}$`).

### Verification Commands
```powershell
# Frontend (4 files / 58 tests passing)
npx tsc --noEmit
npm run lint
npm test
npx expo-doctor
npx expo export --platform web

# Backend (2 suites / 16 tests passing)
cd backend
npm run build
npm run lint
npm test
npm run test:e2e
```

## 8. Documentation Index

- [docs/TEST_USERS.md](docs/TEST_USERS.md) — 20 synthetic test accounts & Work ID rules
- [docs/WORKPULSE_V4_INTELLIGENCE_SPEC.md](docs/WORKPULSE_V4_INTELLIGENCE_SPEC.md) — V4 Intelligence formulas, APIs, security matrix & release status
- [infrastructure/README.md](infrastructure/README.md) — Self-hosted intranet Docker & Nginx proxy setup
- [ARCHITECTURE.md](ARCHITECTURE.md) — Backend & intranet architecture
- [DATABASE.md](DATABASE.md) — Schema, 27 tables, 33 RLS policies & runtime roles
- [docs/PHASE6_ADMINISTRATION_READINESS.md](docs/PHASE6_ADMINISTRATION_READINESS.md) — Administration permission matrix
- [docs/PHASE7_RELEASE_READINESS.md](docs/PHASE7_RELEASE_READINESS.md) — Native Android acceptance & release gates
