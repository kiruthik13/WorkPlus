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

interface RawTaskRow {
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

export interface BackendWorkspaceData {
  employees: Employee[];
  teams: Team[];
  projects: Project[];
  tasks: Task[];
  notifications: AppNotification[];
  strategicApprovals: StrategicApproval[];
  weeklyReports: WeeklyReportDraft[];
}

export async function fetchBackendWorkspaceData(role: Role): Promise<BackendWorkspaceData> {
  const canViewApprovals = role === 'cto' || role === 'manager';

  const [usersRaw, teamsRaw, projectsRaw, tasksRaw, notifsRaw, reportsRaw, approvalsRaw] =
    await Promise.all([
      apiRequest<RawProfileRow[]>('/users'),
      apiRequest<RawTeamRow[]>('/teams'),
      apiRequest<RawProjectRow[]>('/projects'),
      apiRequest<RawTaskRow[]>('/tasks'),
      apiRequest<RawNotificationRow[]>('/notifications'),
      apiRequest<RawWeeklyReportRow[]>('/reports/weekly'),
      canViewApprovals
        ? apiRequest<RawApprovalRow[]>('/strategic-approvals')
        : Promise.resolve([] as RawApprovalRow[]),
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
    managedTeamIds: teams
      .filter((t) => t.managerId === u.id || t.leadId === u.id)
      .map((t) => t.id),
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

  const tasks: Task[] = tasksRaw.map((t) => ({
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

  return {
    employees,
    teams,
    projects,
    tasks,
    notifications,
    strategicApprovals,
    weeklyReports,
  };
}
