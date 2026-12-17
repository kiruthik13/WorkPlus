# WorkPulse — Enterprise PostgreSQL Database Design & Data Dictionary

## 1. Design Principles

- **Normalized Relational Schema**: Every business entity uses UUID primary keys (`gen_random_uuid()`), explicit foreign keys, check constraints, and `timestamptz` for all event timestamps (`date` for calendar deadlines).
- **Canonical Effort Units**: Effort is stored in **integer minutes** (`estimated_minutes`, `logged_minutes`, `weekly_capacity_minutes`, `planned_leave_minutes`) to prevent floating-point rounding drift. API DTOs and frontend views convert cleanly between minutes and hours.
- **Concurrency-Safe Task Codes**: Task codes (`WP-1001`, `WP-1002`, ...) are generated per-organization via a PostgreSQL sequence/counter function (`next_task_code(org_id)`), never via `MAX(code) + 1`.
- **Optimistic Concurrency Control**: `tasks` carries an integer `version` column incremented on every mutation; updates validate `version` to prevent lost writes.
- **Authoritative Sources of Truth**:
  - **Team Membership**: `team_memberships` (active rows `left_at IS NULL`, partial unique index on `employee_id` where `left_at IS NULL` for single-team membership) is the authoritative source; `team_transfer_history` records immutable transfer audit trails.
  - **Reporting Hierarchy**: `profiles.manager_id` (validated by DB trigger/check against cycles, self-reporting, and role rank) is authoritative for direct reporting.
  - **Task Ownership & Assignment**: `tasks.owner_id` (accountable owner) and `tasks.assignee_id` (current executor) are authoritative on `tasks`, with every change recorded atomically in `task_assignment_history`.
- **Row Level Security (RLS)**: All tenant tables enable `ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`. The NestJS API executes database transactions under a least-privileged role (`workpulse_app`) and sets transaction-local `SET LOCAL app.current_org_id`, `SET LOCAL app.current_profile_id`, and `SET LOCAL app.current_role` via `set_config(..., true)`.

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    organizations ||--o{ profiles : "employs"
    organizations ||--o{ teams : "contains"
    organizations ||--o{ projects : "owns"
    organizations ||--o{ tasks : "tracks"

    profiles ||--o{ team_memberships : "belongs_to"
    teams ||--o{ team_memberships : "has_members"
    profiles ||--o{ team_transfer_history : "transfers"
    profiles ||--o{ employee_skills : "has"
    profiles ||--o{ leave_records : "takes"

    projects ||--o{ project_teams : "assigned_to"
    teams ||--o{ project_teams : "works_on"
    projects ||--o{ milestones : "defines"
    projects ||--o{ tasks : "scopes"

    tasks ||--o{ tasks : "parent_subtask"
    tasks ||--o{ task_collaborators : "has"
    tasks ||--o{ task_dependencies : "depends_on"
    tasks ||--o{ task_checklists : "contains"
    tasks ||--o{ task_tags : "tagged_with"
    tasks ||--o{ work_sessions : "timed_by"
    tasks ||--o{ work_logs : "logged_in"
    tasks ||--o{ task_comments : "discussed_in"
    tasks ||--o{ task_attachments : "attaches"
    tasks ||--o{ task_status_history : "transitions"
    tasks ||--o{ task_assignment_history : "reassigned"
    tasks ||--o{ task_reviews : "reviewed_by"

    organizations ||--o{ strategic_approvals : "governs"
    profiles ||--o{ weekly_reports : "submits"
    profiles ||--o{ notifications : "receives"
    organizations ||--o{ audit_logs : "audits"
    organizations ||--o{ idempotency_keys : "deduplicates"
```

## 3. Data Dictionary (Core Tables)

| Table | Primary Key | Key Columns & Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `organizations` | `id` (uuid) | `slug` (unique), `name`, `task_seq` (bigint) | Multi-tenant root & concurrency-safe task sequence |
| `profiles` | `id` (uuid) | `auth_user_id` (unique FK `auth.users`), `organization_id`, `employee_code` (unique/org), `role` (`cto\|manager\|team_lead\|member`), `manager_id` (self-FK), `weekly_capacity_minutes` (>0), `planned_leave_minutes` (>=0), `availability`, `is_active` | Employee identity linked to Supabase Auth |
| `teams` | `id` (uuid) | `organization_id`, `code` (unique/org), `name`, `manager_id` (FK `profiles`), `lead_id` (FK `profiles`) | Organizational teams with Manager & Lead |
| `team_memberships` | `id` (uuid) | `team_id`, `employee_id`, `joined_at`, `left_at`, partial unique `(employee_id) WHERE left_at IS NULL` | Authoritative active team membership |
| `team_transfer_history` | `id` (uuid) | `employee_id`, `from_team_id`, `to_team_id`, `transferred_by`, `reason`, `handover_summary` | Immutable team transfer audit log |
| `employee_skills` | `id` (uuid) | `employee_id`, `skill` (unique per employee) | Normalized employee skills for recommendation |
| `leave_records` | `id` (uuid) | `employee_id`, `start_date`, `end_date` (>= start_date), `minutes` (>0) | Planned leave deductions |
| `projects` | `id` (uuid) | `organization_id`, `code` (unique/org), `status`, `owner_id`, `start_date`, `target_end_date` | Company projects |
| `project_teams` | `(project_id, team_id)` | Composite PK | Teams allocated to a project |
| `milestones` | `id` (uuid) | `project_id`, `title`, `due_date`, `completed`, `owner_id` | Project delivery milestones |
| `tasks` | `id` (uuid) | `organization_id`, `task_code` (unique/org), `project_id`, `team_id`, `parent_task_id`, `category`, `visibility`, `created_by`, `owner_id`, `assignee_id`, `status`, `priority`, `estimated_minutes` (>0 or null), `actual_minutes` (>=0), `progress_percent` (0..100), `progress_reassessment_required`, `start_date`, `due_date`, `original_due_date`, `requires_review`, `version`, `is_archived`, `is_recurring`, `recurrence_rule` | Core hierarchical & lifecycle-governed task entity |
| `task_collaborators` | `(task_id, employee_id)` | Composite PK | Authorized task collaborators |
| `task_dependencies` | `(task_id, depends_on_task_id)` | Composite PK, `CHECK (task_id <> depends_on_task_id)` | Blocking task dependencies (cycle-checked) |
| `task_checklists` | `id` (uuid) | `task_id`, `title`, `completed`, `sort_order` | Task checklist items |
| `task_tags` | `(task_id, tag)` | Composite PK | Normalized task tags |
| `work_sessions` | `id` (uuid) | `task_id`, `employee_id`, `started_at`, `paused_at`, `ended_at`, `accumulated_seconds`, `status` (`active\|paused\|stopped`) | Persistent server-backed work timer |
| `work_logs` | `id` (uuid) | `task_id`, `employee_id`, `logged_minutes` (>0), `note`, `logged_at` | Immutable time logs |
| `task_comments` | `id` (uuid) | `task_id`, `author_id`, `body`, `mentions` (uuid[]) | Task discussion comments |
| `task_attachments` | `id` (uuid) | `task_id`, `uploaded_by`, `file_name`, `storage_bucket`, `storage_path`, `size_bytes`, `attachment_type` | Private Supabase Storage metadata |
| `task_status_history` | `id` (uuid) | `task_id`, `actor_id`, `from_status`, `to_status`, `reason`, `detail`, `created_at` | Immutable lifecycle transition log |
| `task_assignment_history` | `id` (uuid) | `task_id`, `actor_id`, `from_assignee_id`, `to_assignee_id`, `reason`, `created_at` | Immutable assignment/reassignment log |
| `task_reviews` | `id` (uuid) | `task_id`, `reviewer_id`, `decision` (`approved\|rework_required`), `feedback`, `submitted_at`, `reviewed_at` | Formal review decisions (no self-approval) |
| `strategic_approvals` | `id` (uuid) | `organization_id`, `project_id`, `requested_by_id`, `decided_by_id`, `title`, `impact`, `status` | CTO strategic approval queue |
| `weekly_reports` | `id` (uuid) | `organization_id`, `employee_id`, `week_label`, `summary_text`, `hours_logged_minutes`, `status`, unique `(employee_id, week_label)` | Weekly work reports |
| `notifications` | `id` (uuid) | `organization_id`, `recipient_id`, `actor_id`, `category`, `priority`, `title`, `message`, `is_read`, `related_task_id`, `related_team_id`, `related_project_id` | Role-scoped user notifications |
| `audit_logs` | `id` (uuid) | `organization_id`, `actor_id`, `action`, `entity_type`, `entity_id`, `metadata` (jsonb), `created_at` | Security & operational audit trail |
| `idempotency_keys` | `id` (uuid) | `organization_id`, `actor_id`, `idempotency_key`, `endpoint`, `response_status`, `response_body`, unique `(actor_id, endpoint, idempotency_key)` | Duplicate submission prevention |
