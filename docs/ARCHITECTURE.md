# WorkPulse — Architecture, RBAC Matrix & Integration Guide

## 1. Frontend Architecture

```
src/
├── app/                      # Expo Router screens & role-scoped navigators
│   ├── (auth)/               # Welcome & Login (with Demo Access Panel)
│   ├── (cto)/                # Home | Teams | Tasks | Reports | Profile
│   ├── (manager)/            # Home | My Work | Teams | Reports | Profile
│   ├── (team-lead)/          # Home | Tasks | Team | Reviews | Profile
│   ├── (member)/             # Home | My Tasks | Create | Calendar | Profile
│   ├── task/[id].tsx         # Unified Task Detail (Overview, Tree/Deps, Work/Chat, History)
│   ├── task/create.tsx       # Task Creation, Smart Recommendation & Workload Simulation
│   ├── team/[id].tsx         # Team Detail & Capacity View
│   ├── employee/[id].tsx     # Employee Profile, Skills & Task History
│   └── notifications.tsx     # In-App Notification Center
├── components/
│   ├── ui/Primitives.tsx     # Design system primitives (Card, Badge, Avatar, ProgressBar, etc.)
│   ├── charts/Charts.tsx     # SVG DonutGauge, TrendSparklineChart, BarComparisonChart
│   ├── dashboard/            # Shared DashboardHeader
│   ├── tasks/                # Shared TaskCard
│   └── screens/              # Reusable feature views (TasksHub, TeamsDirectory, ReviewsQueue, ReportsAnalytics, ProfileSettings, TaskCreateForm)
├── features/
│   ├── tasks/lifecycle.ts    # Centralized state machine & transition validation
│   ├── tasks/dependencies.ts # Cycle detection & deadline risk assessment
│   ├── workload/             # Explainable workload & rule-based employee recommendation
│   └── analytics/            # Dynamic KPI aggregation, weekly summary & CSV builder
├── permissions/rbac.ts       # Centralized RBAC & cross-team isolation evaluator
├── repositories/             # Repository interface & AsyncStorage implementation
├── stores/useAppStore.ts     # Zustand store + persistence + timer
├── mock/                     # 34 employees, 6 teams, 8 projects, 108 tasks, notifications
└── theme/tokens.ts           # Centralized Light & Dark design tokens
```

## 2. RBAC Permission Matrix

| Capability | CTO | Manager (Own Teams) | Manager (Other Teams) | Team Lead (Own Team) | Team Member |
| --- | --- | --- | --- | --- | --- |
| View company-wide dashboards & projects | Yes | Yes | Read-only | No | No |
| View unrelated team tasks & directory | Yes | Yes | Read-only | No (Isolated) | No (Isolated) |
| Create individual tasks | Yes | Yes | N/A | Yes | Yes |
| Assign / delegate tasks | Any employee | Managed hierarchy | No | Own team only | Self only |
| Edit / reassign tasks | All | Managed hierarchy | No | Own team | Own tasks only |
| Approve / request rework | Yes (no self-approve) | Managed hierarchy (no self-approve) | No | Own team (no self-approve) | No |
| Strategic approvals | Yes | No | No | No | No |
| Cross-team dependency details | Visible | Visible (read-only) | Visible (read-only) | Masked (`External Team Dependency`) | Masked |

## 3. Screen Inventory

1. **Splash Overlay** (`src/app/_layout.tsx`) — Animated brand launch & hydration gate.
2. **Welcome** (`src/app/(auth)/welcome.tsx`) — Enterprise value proposition & entry.
3. **Login & Demo Access** (`src/app/(auth)/login.tsx`) — Zod-validated form, password toggle, remember me, forgot password modal, 7 demo presets.
4. **CTO Home** (`src/app/(cto)/index.tsx`) — Executive KPIs, completion trend, strategic approvals, manager & team drill-down, milestones, attention required, CTO tasks.
5. **Manager Home** (`src/app/(manager)/index.tsx`) — Management vs. My Work toggle, CTO-assigned tasks, team workload, availability, company-wide read-only overview.
6. **Team Lead Home** (`src/app/(team-lead)/index.tsx`) — Team KPIs, member workload, milestones, blocked tasks, lead tasks.
7. **Team Member Home** (`src/app/(member)/index.tsx`) — Daily productivity donut, active focus card with live Work Timer, today's queue, team-shared tasks.
8. **Tasks Hub** (`src/components/screens/TasksHubView.tsx`) — List (search/sort/filter), Kanban (validated moves), Calendar (Month/Week/Day + date-based create).
9. **Task Detail** (`src/app/task/[id].tsx`) — Overview, Delegation Tree & Dependencies/Risk, Work Timer/Logs & Comments, Review & Activity History.
10. **Task Create & Delegate** (`src/components/screens/TaskCreateFormView.tsx`) — Form, rule-based Smart Match, interactive capacity simulation.
11. **Teams & Directory** (`src/components/screens/TeamsDirectoryView.tsx`) — Teams, People search, Hierarchy tree, Create Team modal.
12. **Review Queue** (`src/components/screens/ReviewsQueueView.tsx`) — Pending review duration, acceptance criteria, Approve / Request Rework.
13. **Reports & Analytics** (`src/components/screens/ReportsAnalyticsView.tsx`) — Gauges, trends, effort comparison, project health, editable Weekly Summary, CSV export.
14. **Notifications Center** (`src/app/notifications.tsx`) — Category filters, unread count, mark all read, deep links.
15. **Team Detail** (`src/app/team/[id].tsx`) & **Employee Profile** (`src/app/employee/[id].tsx`) — Drill-down views with RBAC guards.
16. **Profile & Settings** (`src/components/screens/ProfileSettingsView.tsx`) — Theme switcher, Demo Account Switcher, Reset Demo Data, Sign Out.

## 4. Future NestJS & On-Premises Infrastructure Architecture

> **IT Approval Notice:** Actual infrastructure selection and deployment require company IT and security approval. No live backend or on-premises infrastructure is connected in this prototype phase.

```
React Native Mobile App
  → Authorized Company Wi-Fi / LAN
  → Internal Firewall (VLAN & Subnet Restrictions)
  → Private HTTPS NestJS API (Internal DNS + Trusted TLS Certs)
  → Local PostgreSQL or Self-Hosted Supabase
  → Local Redis (Sessions, Rate Limits, Queues)
  → Private File Storage (On-Premises Object / NAS Storage)
```

### On-Premises & Security Requirements

1. **Internal Networking & TLS:** Internal DNS resolution, private CA / trusted HTTPS certificates (certificate pinning or internal trust store), VLAN/firewall isolation, and zero public internet API exposure.
2. **Offline-of-Public-Internet Operation:** The mobile app and internal NestJS/PostgreSQL/Redis stack must operate seamlessly on company Wi-Fi/LAN even when public internet access is unavailable.
3. **No Unauthorized External VPN:** Enforce corporate LAN/MDM network posture checks via server-side challenge verification rather than relying on SSID/local IP alone.
4. **Server-Side Auth, RBAC & DB Isolation:** Mirror `src/permissions/rbac.ts` in NestJS Guards (`RolesGuard`, `TeamScopeGuard`) and PostgreSQL Row-Level Security / team-scoped queries.
5. **Protected Data Handling in Production:**
   - **Secure Credential Storage:** Store JWT/refresh tokens in `expo-secure-store` (Keychain/Keystore), never in plain `AsyncStorage`.
   - **Restricted Persistent Caching:** Do not persist sensitive corporate task payloads unencrypted on disk; clear cached views on logout, session expiry, or network loss.
   - **Protected Attachment Access:** Serve attachments via short-lived authenticated internal URLs, never public buckets.
   - **Session Revalidation, Cancellation & Idempotency:** Revalidate session on network restore, cancel in-flight requests via `AbortController` on disconnect/account switch, and enforce idempotency keys to prevent duplicate submissions.
6. **Local Backup & Recovery:** Automated nightly PostgreSQL point-in-time recovery snapshots and encrypted off-host local backups.
7. **Repository Swap:** Implement `WorkPulseRepository` (`src/repositories/workpulseRepository.ts`) using an authenticated NestJS REST client and replace `MockNetworkAccessService` with an internal HTTPS challenge verifier (`NetworkAccessService`).


---

## Phase 4: Enterprise Backend & Intranet-Only API Integration

### Production Intranet Architecture
```
React Native Mobile App (Expo)
  -> Authorized Company Wi-Fi / LAN
  -> Internal Firewall / VLAN
  -> Private HTTPS NestJS Modular Monolith (/api/v1)
  -> Supabase PostgreSQL (RLS + FORCE RLS) + Supabase Auth + Private Storage
```

### Frontend-to-Backend Requirement Mapping
| Frontend Module / Screen | Backend Endpoint Group | Integration Method |
| :--- | :--- | :--- |
| `(network)/verify.tsx` & `NetworkAccessProvider` | `GET /api/v1/network/verify`, `GET /api/v1/network/health` | `BackendNetworkAccessService` (fail-closed in production; dev-only `MockNetworkAccessService` isolated) |
| `(auth)/login.tsx`, session restore, logout | `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` | `expo-secure-store` native token storage + `AuthService` |
| CTO / Manager / Team Lead / Member Dashboards | `GET /api/v1/analytics/overview`, `GET /api/v1/analytics/projects`, `GET /api/v1/analytics/teams`, `GET /api/v1/strategic-approvals` | TanStack React Query hooks (`useAnalyticsOverview`, etc.) |
| `teams.tsx`, `team/[id].tsx`, `employee/[id].tsx` | `GET/POST /api/v1/teams`, `POST /api/v1/teams/:id/members`, `DELETE /api/v1/teams/:id/members/:empId`, `POST /api/v1/teams/transfer`, `GET /api/v1/users` | Transactional NestJS `TeamsService` & `UsersService` |
| `tasks.tsx`, `task/create.tsx`, `task/[id].tsx` | `GET/POST/PATCH /api/v1/tasks`, `POST /api/v1/tasks/:id/transition`, `POST /api/v1/tasks/:id/assign`, `POST /api/v1/tasks/:id/comments`, `POST /api/v1/tasks/:id/work-logs` | React Query mutations with `Idempotency-Key` & optimistic version |
| `reviews.tsx` & Review Actions | `GET /api/v1/reviews/queue`, `POST /api/v1/reviews/:taskId/decision` | Server-enforced `resolveAuthorizedReviewer` & no self-approval |
| Work Timer | `POST /api/v1/work-logs/timer/start`, `POST /api/v1/work-logs/timer/pause`, `POST /api/v1/work-logs/timer/stop` | Persistent `work_sessions` + automatic reconciliation on disconnect |
| Workload & Smart Recommendations | `GET /api/v1/workload/employees`, `POST /api/v1/workload/simulate`, `GET /api/v1/workload/recommend` | Server-side capacity calculation in integer minutes |
| `reports.tsx` & CSV Export | `GET/POST /api/v1/reports/weekly`, `GET /api/v1/reports/export/csv` | Server-authorized report generation |
| `notifications.tsx` | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all` | Scoped per-recipient notifications |
| Task Attachments | `POST /api/v1/attachments/upload-url`, `GET /api/v1/attachments/:id/download-url` | Private Supabase Storage signed URLs mediated by NestJS RBAC |

### Production Security & Operational Requirements
1. **No Direct Mobile-to-DB Access**: Mobile clients only communicate with the private NestJS HTTPS API; public Supabase Data API access is disabled/blocked by RLS for unauthenticated callers.
2. **Internal DNS & Trusted TLS**: Production builds require `EXPO_PUBLIC_API_URL` pointing to an internal HTTPS hostname with valid enterprise CA certificates (no TLS bypass, no hardcoded IPs).
3. **Fail-Closed Network Guard**: Production mode (`EXPO_PUBLIC_ALLOW_NETWORK_SIMULATOR !== 'true'`) never loads `MockNetworkAccessService` and blocks all protected routes/queries if `GET /api/v1/network/verify` fails.
4. **Cache Isolation**: On logout, account switch, or network loss, React Query caches (`queryClient.clear()`) and transient UI state are purged immediately.
