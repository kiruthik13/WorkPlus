# WorkPulse V4 — Decision Intelligence Specification & Release Readiness

## 1. Implementation Status Matrix

| Stage | Scope | Status |
| :--- | :--- | :--- |
| V4-A | Repository audit, README accuracy fixes & NestJS `IntelligenceModule` | **PASS** |
| V4-B | Four distinct role-based dashboards (CTO, Manager, Team Lead, Member) | **PASS** |
| V4-C | Read-only What-If Assignment Simulator (`POST /intelligence/assignment-simulation`) | **PASS** |
| V4-D | Bottleneck Impact Map, Delegation Trace & Review Intelligence | **PASS** |
| V4-E | Daily Focus Planner, Daily Brief, EOD Summary, Effort Analysis, Handover Preview, Meeting Items | **PASS** |
| V4-F | Full regression (`tsc`, `lint`, `vitest`, `expo-doctor`, `jest`, live E2E) & V4 docs | **PASS** (Native Android & Docker runtime remain separately tracked **BLOCKED** gates) |

---

## 2. Mathematical Metric Definitions

- **Remaining Effort (task):** `max(0, round(estimated_minutes * (100 - progress_percent) / 100))`. Returns `null` (`Insufficient Data`) if `estimated_minutes` is missing or `<= 0`.
- **Available Horizon Capacity:** `max(0, round(((weekly_capacity_minutes - planned_leave_minutes) / working_days_per_week) * working_days_until_due) - competing_remaining_minutes)`.
- **Capacity Shortage:** `max(0, remaining_minutes - available_horizon_capacity)`.
- **Utilization %:** `round((allocated_remaining_minutes / available_weekly_minutes) * 100)` (`100%` safe guard if `available_weekly_minutes === 0`).
- **What-If Reassignment:** Subtracts the simulated task's existing remaining effort from the current assignee before computing projected utilization (prevents double-counting).
- **Effort-Weighted Delegation Progress:** `round(sum(leaf.estimated_minutes * leaf.progress_percent) / sum(leaf.estimated_minutes))` across leaf subtasks (`null` if any leaf lacks an estimate).
- **First-Pass Approval Rate:** `round((tasks_approved_on_first_review / tasks_with_at_least_one_completed_review) * 100)` (`N/A` when denominator is 0).
- **Estimation Variance (completed tasks only):** `actual_logged_minutes - estimated_minutes` and `round((variance / estimated_minutes) * 100)`.

---

## 3. Security & Privacy Matrix

- All intelligence queries execute inside `DatabaseService.withActorTransaction(actor, ...)` using `workpulse_runtime` + `SET LOCAL ROLE workpulse_app` + PostgreSQL RLS.
- **Cross-Team Masking:** Dependency traversal masks any unauthorized task ID outside the actor's RLS-visible set as `External Team Dependency` without exposing task names, employee identities, or project names.
- **Read-Only Simulations:** `POST /api/v1/intelligence/assignment-simulation` (CTO/Manager/Team Lead only; Member `403`) and `POST /api/v1/intelligence/handover-preview` (CTO/Manager in-hierarchy only; Member/Team Lead/cross-Manager `403`) never mutate database records.
- **No External AI / No Surveillance:** Zero external AI APIs, no commit-count or timer-hour employee scoring, and no hidden monitoring.

---

## 4. Future Extension Roadmap (Documented Only — Not Integrated)

1. **Local On-Premises AI Assistant:** Approved internal LLM explaining authorized WorkPulse data without external internet calls.
2. **Git Repository Integration:** Linking approved commits/PRs to tasks as evidence (never as automated productivity scoring).
3. **Attendance Integration:** Linking approved attendance/leave systems via the existing 8-digit Work ID (`profiles.employee_code`) without collecting biometric templates.
4. **Statistical Constraint Scheduling:** Future optimization once sufficient historical completion data is available.
