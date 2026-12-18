import { PendingTaskEdits, retryable, taskEditBody } from './backendWrites';
import { workpulseQueryClient } from './queryClient';
import { replaceEqualDeep } from '@tanstack/react-query';
import { apiRequest } from './apiClient';
import {
  AppNotification,
  Employee,
  Project,
  Role,
  StrategicApproval,
  Task,
  Team,
  WeeklyReportDraft,
} from '@/types/domain';

interface RawProfileRow {
  id: string;
  employee_code: string;
  name: string;
  email: string;
  email_change_count?: number;
  role: Role;
  title: string;
  avatar_color: string;
  team_id: string | null;
  manager_id: string | null;
  skills: string[];
  weekly_capacity_minutes: number;
  planned_leave_minutes: number;
  availability: Employee['availability'];
  experience_years: number;
  joined_at: string;
  is_active: boolean;
}

interface RawTeamRow {
  id: string;
  code: string;
  name: string;
  description: string;
  department: string;
  manager_id: string;
  lead_id: string;
  member_ids: string[];
  color: string;
}

interface RawProjectRow {
  id: string;
  code: string;
  name: string;
  description: string;
  status: Project['status'];
  owner_id: string;
  team_ids: string[];
  member_ids?: string[];
  start_date: string;
  target_end_date: string;
  milestones: Project['milestones'];
}

interface RawAttachmentRow {
  id: string;
  file_name: string;
  size_bytes: number;
  attachment_type: 'document' | 'image' | 'archive' | 'link';
  description?: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface RawTaskRow {
  id: string;
  task_code: string;
  title: string;
  description: string;
  project_id: string;
  category: Task['category'];
  team_id: string | null;
  owner_id: string;
  assignee_id: string;
  created_by: string;
  collaborator_ids?: string[];
  parent_task_id: string | null;
  priority: Task['priority'];
  status: Task['status'];
  start_date: string;
  due_date: string;
  original_due_date: string;
  estimated_minutes: number | null;
  actual_minutes: number;
  progress_percent: number;
  acceptance_criteria?: string[];
  dependency_ids?: string[];
  tags?: string[];
  requires_review: boolean;
  visibility: Task['visibility'];
  blocker_reason?: string | null;
  reopened_reason?: string | null;
  is_archived: boolean;
  is_recurring: boolean;
  recurrence_rule?: Task['recurrenceRule'] | null;
  submitted_for_review_at?: string | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
  version?: number;
  attachments?: RawAttachmentRow[];
}

interface RawNotificationRow {
  id: string;
  recipient_id: string;
  actor_id?: string | null;
  category: AppNotification['category'];
  priority: AppNotification['priority'];
  title: string;
  message: string;
  is_read: boolean;
  related_task_id?: string | null;
  related_team_id?: string | null;
  related_project_id?: string | null;
  created_at: string;
}

interface RawApprovalRow {
  id: string;
  title: string;
  description: string;
  requested_by_id: string;
  project_id: string;
  impact: StrategicApproval['impact'];
  status: StrategicApproval['status'];
  created_at: string;
  decided_at?: string | null;
}

interface RawWeeklyReportRow {
  id: string;
  employee_id: string;
  week_label: string;
  summary_text: string;
  hours_logged_minutes: number;
  status: WeeklyReportDraft['status'];
  updated_at: string;
  submitted_at?: string | null;
}

interface RawWorkSessionRow {
  id: string;
  task_id: string;
  status: 'active' | 'paused' | 'stopped';
  started_at: string;
  accumulated_seconds: number;
}

export interface BackendWorkspaceData {
  employees: Employee[];
  teams: Team[];
  projects: Project[];
  tasks: Task[];
  notifications: AppNotification[];
  strategicApprovals: StrategicApproval[];
  weeklyReports: WeeklyReportDraft[];
  activeTimer?: {
    taskId: string;
    startedAtMs: number | null;
    accumulatedSeconds: number;
    isRunning: boolean;
  } | null;
}

export function mapTask(t: RawTaskRow): Task {
  return {
    id: t.id,
    code: t.task_code,
    title: t.title,
    description: t.description ?? '',
    projectId: t.project_id,
    category: t.category,
    owningTeamId: t.team_id,
    ownerId: t.owner_id,
    assigneeId: t.assignee_id,
    creatorId: t.created_by,
    collaboratorIds: t.collaborator_ids ?? [],
    parentTaskId: t.parent_task_id,
    priority: t.priority,
    status: t.status,
    startDate: String(t.start_date).slice(0, 10),
    dueDate: String(t.due_date).slice(0, 10),
    originalDueDate: String(t.original_due_date).slice(0, 10),
    estimatedHours:
      t.estimated_minutes !== null && t.estimated_minutes !== undefined
        ? Number((t.estimated_minutes / 60).toFixed(2))
        : null,
    actualHours: Number(((t.actual_minutes ?? 0) / 60).toFixed(2)),
    progress: Number(t.progress_percent ?? 0),
    acceptanceCriteria: t.acceptance_criteria ?? [],
    checklist: [],
    tags: t.tags ?? [],
    dependencyIds: t.dependency_ids ?? [],
    requiresReview: Boolean(t.requires_review),
    visibility: t.visibility,
    attachments: (t.attachments ?? []).map((a) => ({
      id: a.id,
      name: a.file_name,
      sizeLabel: `${Math.max(1, Math.round((a.size_bytes ?? 0) / 1024))} KB`,
      type: a.attachment_type,
      description: a.description ?? undefined,
      uploadedBy: a.uploaded_by,
      uploadedAt: a.created_at,
    })),
    workLogs: [],
    comments: [],
    reviewHistory: [],
    activityHistory: [],
    blockerReason: t.blocker_reason ?? undefined,
    reopenedReason: t.reopened_reason ?? undefined,
    isArchived: Boolean(t.is_archived),
    isRecurring: Boolean(t.is_recurring),
    recurrenceRule: t.recurrence_rule ?? undefined,
    submittedForReviewAt: t.submitted_for_review_at ?? undefined,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    completedAt: t.completed_at ?? undefined,
    version: t.version ?? 1,
  };
}

type Page = { fingerprint: string; items: RawTaskRow[] | null; next: string | null };
type CachedPage = { fingerprint: string; tasks: Task[] };

// Each instance belongs to one verified session. Publish the new page set atomically.
export class TaskPages {
  private cache = new Map<string, CachedPage>();

  async read(signal?: AbortSignal): Promise<Task[]> {
    const fresh = new Map<string, CachedPage>();
    const tasks: Task[] = [];
    let after = '';
    while (true) {
      const cached = this.cache.get(after);
      const query = '/tasks?limit=100' + (after ? '&after=' + encodeURIComponent(after) : '') +
        (cached ? '&known=' + cached.fingerprint : '');
      const page: Page | RawTaskRow[] = await apiRequest(query, { signal });
      // The original API ignores pagination parameters and returns the full list.
      if (Array.isArray(page)) {
        if (after) throw new Error('Task API changed during refresh.');
        return page.map(mapTask);
      }
      if (!page || !/^[a-f0-9]{64}$/.test(page.fingerprint) ||
          (page.next !== null && (typeof page.next !== 'string' || page.next <= after))) {
        throw new Error('Invalid task page. Refresh again.');
      }
      const rows = page.items === null && cached?.fingerprint === page.fingerprint
        ? cached.tasks : page.items?.map(mapTask);
      if (!rows || (page.next && page.next !== rows[rows.length - 1]?.id)) {
        throw new Error('Incomplete task page. Refresh again.');
      }
      fresh.set(after, { fingerprint: page.fingerprint, tasks: rows });
      tasks.push(...rows);
      if (!page.next) break;
      after = page.next;
    }
    this.cache = fresh;
    return tasks.sort(compareTasks);
  }
}

export function reconcileWorkspace(previous: BackendWorkspaceData, incoming: BackendWorkspaceData): BackendWorkspaceData {
  const byId = new Map(previous.tasks.map(t => [t.id, t]));
  const tasks = incoming.tasks.map(t => replaceEqualDeep(byId.get(t.id), t) as Task);
  const unchanged = tasks.length === previous.tasks.length && tasks.every((t, i) => t === previous.tasks[i]);
  return {
    employees: replaceEqualDeep(previous.employees, incoming.employees),
    teams: replaceEqualDeep(previous.teams, incoming.teams),
    projects: replaceEqualDeep(previous.projects, incoming.projects),
    tasks: unchanged ? previous.tasks : tasks,
    notifications: replaceEqualDeep(previous.notifications, incoming.notifications),
    strategicApprovals: replaceEqualDeep(previous.strategicApprovals, incoming.strategicApprovals),
    weeklyReports: replaceEqualDeep(previous.weeklyReports, incoming.weeklyReports),
    activeTimer: incoming.activeTimer ?? null,
  };
}

// PATCH returns the base task only. Preserve lists and details absent from that projection.
export function mergeTaskEdit(tasks: Task[], row: RawTaskRow): Task[] {
  const index = tasks.findIndex(task => task.id === row.id);
  if (index < 0 || !row.version || (tasks[index].version ?? 0) >= row.version) return tasks;
  const previous = tasks[index];
  const updated = mapTask(row);
  const result = tasks.slice();
  result[index] = {
    ...previous, title: updated.title, description: updated.description,
    priority: updated.priority, dueDate: updated.dueDate, estimatedHours: updated.estimatedHours,
    progress: updated.progress, updatedAt: updated.updatedAt, version: row.version,
  };
  return previous.dueDate === updated.dueDate ? result : result.sort(compareTasks);
}

function compareTasks(a: Task, b: Task) {
  return a.dueDate.localeCompare(b.dueDate) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
}

export class WorkspaceSync {
  private pages = new TaskPages();
  private controller = new AbortController();
  private running?: Promise<void>;
  private dirty = false;
  private timer?: ReturnType<typeof setTimeout>;
  private failures = 0;

  constructor(readonly queue?: PendingTaskEdits) {}

  get signal() { return this.controller.signal; }

  async edit(task: Task, patch: Partial<Task>, refresh: () => Promise<void>) {
    const body = taskEditBody(patch, task.version);
    try {
      const row = await apiRequest<RawTaskRow>('/tasks/' + task.id, {
        method: 'PATCH', body, signal: this.signal,
      });
      if (this.signal.aborted) throw new Error('Session changed. Refresh to verify the edit.');
      this.markChanged();
      return { row };
    } catch (error) {
      if (this.signal.aborted || !this.queue || !retryable(error) || !task.version || patch.visibility) throw error;
      const warning = await this.queue.enqueue({ taskId: task.id, body });
      this.retry(refresh);
      return { warning };
    }
  }

  markChanged() {
    if (this.running) this.dirty = true;
  }

  stop() {
    clearTimeout(this.timer);
    this.controller.abort();
  }

  retry(refresh: () => Promise<void>) {
    if (this.signal.aborted || this.timer) return;
    const delay = Math.min(60000, 2000 * 2 ** Math.min(this.failures++, 5));
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.signal.aborted) void refresh().catch(() => undefined);
    }, delay);
  }

  refresh(role: Role, apply: (data: BackendWorkspaceData, rejected: string[]) => void, afterWrite = false) {
    if (this.running) {
      if (afterWrite) this.dirty = true;
      return this.running;
    }
    const run = async () => {
      const rejected: string[] = [];
      do {
        this.dirty = false;
        if (this.queue) rejected.push(...await this.queue.flush(this.signal));
        if (this.signal.aborted) return;
        const data = await fetchBackendWorkspaceData(role, this.pages, this.signal);
        if (this.signal.aborted) return;
        if (!this.dirty) apply(data, rejected);
      } while (this.dirty);
      this.failures = 0;
      clearTimeout(this.timer);
      this.timer = undefined;
      void workpulseQueryClient.invalidateQueries({ queryKey: ['workpulse', 'intelligence'] });
    };
    this.running = run().catch(error => {
      if (this.signal.aborted) return;
      if (this.dirty || retryable(error)) {
        this.retry(() => this.refresh(role, apply));
      }
      throw error;
    }).finally(() => { this.running = undefined; });
    return this.running;
  }
}

export async function fetchBackendWorkspaceData(role: Role, pages = new TaskPages(), signal?: AbortSignal): Promise<BackendWorkspaceData> {
  const canViewApprovals = role === 'cto' || role === 'manager';

  const [usersRaw, teamsRaw, projectsRaw, tasks, notifsRaw, reportsRaw, approvalsRaw, activeSessionRaw] =
    await Promise.all([
      apiRequest<RawProfileRow[]>('/users', { signal }),
      apiRequest<RawTeamRow[]>('/teams', { signal }),
      apiRequest<RawProjectRow[]>('/projects', { signal }),
      pages.read(signal),
      apiRequest<RawNotificationRow[]>('/notifications', { signal }),
      apiRequest<RawWeeklyReportRow[]>('/reports/weekly', { signal }),
      canViewApprovals
        ? apiRequest<RawApprovalRow[]>('/strategic-approvals', { signal })
        : Promise.resolve([] as RawApprovalRow[]),
      apiRequest<RawWorkSessionRow | null>('/work-logs/timer/active', { signal }).catch(() => null),
    ]);

  const teams: Team[] = teamsRaw.map((t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
    description: t.description ?? '',
    department: t.department,
    managerId: t.manager_id,
    leadId: t.lead_id,
    memberIds: t.member_ids ?? [],
    color: t.color ?? '#4F46E5',
  }));

  const managed = new Map<string, string[]>();
  for (const team of teams) {
    for (const id of new Set([team.managerId, team.leadId])) {
      if (!id) continue;
      const ids = managed.get(id) ?? [];
      ids.push(team.id);
      managed.set(id, ids);
    }
  }
  const employees: Employee[] = usersRaw.map((u) => ({
    id: u.id,
    employeeCode: u.employee_code,
    name: u.name,
    email: u.email,
    emailChangeCount: Number(u.email_change_count ?? 0),
    role: u.role,
    title: u.title,
    avatarColor: u.avatar_color ?? '#4F46E5',
    teamId: u.team_id,
    managedTeamIds: managed.get(u.id) ?? [],
    managerId: u.manager_id,
    skills: u.skills ?? [],
    weeklyCapacityHours: Math.round((u.weekly_capacity_minutes ?? 2400) / 60),
    plannedLeaveHours: Math.round((u.planned_leave_minutes ?? 0) / 60),
    availability: u.availability ?? 'available',
    experienceYears: Number(u.experience_years ?? 1),
    joinedAt: String(u.joined_at ?? '').slice(0, 10),
    isActive: Boolean(u.is_active),
  }));

  const projects: Project[] = projectsRaw.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description ?? '',
    status: p.status,
    ownerId: p.owner_id,
    teamIds: p.team_ids ?? [],
    memberIds: p.member_ids ?? [],
    startDate: String(p.start_date).slice(0, 10),
    targetEndDate: String(p.target_end_date).slice(0, 10),
    milestones: p.milestones ?? [],
  }));

  const notifications: AppNotification[] = notifsRaw.map((n) => ({
    id: n.id,
    recipientId: n.recipient_id,
    actorId: n.actor_id ?? undefined,
    category: n.category,
    priority: n.priority,
    title: n.title,
    message: n.message,
    isRead: Boolean(n.is_read),
    relatedTaskId: n.related_task_id ?? undefined,
    relatedTeamId: n.related_team_id ?? undefined,
    relatedProjectId: n.related_project_id ?? undefined,
    createdAt: n.created_at,
  }));

  const strategicApprovals: StrategicApproval[] = approvalsRaw.map((a) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    requestedById: a.requested_by_id,
    projectId: a.project_id,
    impact: a.impact,
    status: a.status,
    createdAt: a.created_at,
    decidedAt: a.decided_at ?? undefined,
  }));

  const weeklyReports: WeeklyReportDraft[] = reportsRaw.map((r) => ({
    id: r.id,
    employeeId: r.employee_id,
    weekLabel: r.week_label,
    summaryText: r.summary_text,
    completedTaskIds: [],
    hoursLogged: Number(((r.hours_logged_minutes ?? 0) / 60).toFixed(2)),
    status: r.status,
    updatedAt: r.updated_at,
    submittedAt: r.submitted_at ?? undefined,
  }));

  const activeTimer =
    activeSessionRaw && (activeSessionRaw.status === 'active' || activeSessionRaw.status === 'paused')
      ? {
          taskId: activeSessionRaw.task_id,
          startedAtMs:
            activeSessionRaw.status === 'active' && activeSessionRaw.started_at
              ? new Date(activeSessionRaw.started_at).getTime()
              : null,
          accumulatedSeconds: Number(activeSessionRaw.accumulated_seconds ?? 0),
          isRunning: activeSessionRaw.status === 'active',
        }
      : null;

  return {
    employees,
    teams,
    projects,
    tasks,
    notifications,
    strategicApprovals,
    weeklyReports,
    activeTimer,
  };
}
