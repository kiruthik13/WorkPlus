import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor, Role } from '../../common/types/domain.types';
import {
  AssignmentSimulationDto,
  InsightSeverity,
  IntelligenceInsight,
  RiskCategory,
} from './dto/intelligence.dto';

interface TaskRow {
  id: string;
  task_code: string;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  estimated_minutes: number | null;
  progress_percent: number;
  assignee_id: string | null;
  assignee_name: string | null;
  owner_id: string;
  owner_name: string | null;
  team_id: string | null;
  team_name: string | null;
  project_id: string | null;
  project_name: string | null;
  parent_task_id: string | null;
  blocker_reason: string | null;
  requires_review: boolean;
  version: number;
  updated_at: string;
  completed_at: string | null;
}

interface ProfileRow {
  id: string;
  employee_code: string;
  name: string;
  role: Role;
  title: string;
  manager_id: string | null;
  team_id: string | null;
  team_manager_id: string | null;
  weekly_capacity_minutes: number;
  planned_leave_minutes: number;
  availability: string;
  experience_years: number;
  skills: string[];
}

interface OrgCalendar {
  name: string;
  timezone: string;
  workingDays: string[];
  standardWorkingHours: number;
}

const PRIORITY_RANK: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const SEVERITY_RANK: Record<InsightSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function countWorkingDaysBetween(start: Date, end: Date, workingDays: string[]): number {
  const allowed = new Set(
    workingDays.length > 0 ? workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  );
  const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const target = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  if (target < cur) return 0;
  let count = 0;
  let guard = 0;
  while (cur <= target && guard < 366) {
    if (allowed.has(DAY_NAMES[cur.getDay()])) {
      count += 1;
    }
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return count;
}

@Injectable()
export class IntelligenceService {
  constructor(private readonly db: DatabaseService) {}

  private async loadOrgCalendar(
    client: { query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    organizationId: string,
  ): Promise<OrgCalendar> {
    const res = await client.query<{
      name: string;
      timezone: string;
      working_days: string[];
      standard_working_hours: number;
    }>(
      `SELECT name, timezone, working_days, standard_working_hours
       FROM organizations WHERE id = $1 LIMIT 1`,
      [organizationId],
    );
    const row = res.rows[0];
    return {
      name: row?.name ?? 'WorkPulse Enterprise',
      timezone: row?.timezone ?? 'Asia/Kolkata',
      workingDays: Array.isArray(row?.working_days)
        ? row.working_days
        : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      standardWorkingHours: Number(row?.standard_working_hours ?? 8),
    };
  }

  private async loadAuthorizedTasks(
    client: { query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    organizationId: string,
  ): Promise<TaskRow[]> {
    const res = await client.query<TaskRow>(
      `SELECT t.id, t.task_code, t.title, t.status::text, t.priority::text,
              t.due_date::text, t.estimated_minutes, t.progress_percent,
              t.assignee_id, pa.name AS assignee_name,
              t.owner_id, po.name AS owner_name,
              t.team_id, tm.name AS team_name,
              t.project_id, pr.name AS project_name,
              t.parent_task_id, t.blocker_reason,
              t.requires_review, t.version, t.updated_at::text, t.completed_at::text
       FROM tasks t
       LEFT JOIN profiles pa ON pa.id = t.assignee_id
       LEFT JOIN profiles po ON po.id = t.owner_id
       LEFT JOIN teams tm ON tm.id = t.team_id
       LEFT JOIN projects pr ON pr.id = t.project_id
       WHERE t.organization_id = $1 AND t.is_archived = false AND t.status <> 'cancelled'
       ORDER BY t.due_date ASC NULLS LAST, t.created_at DESC`,
      [organizationId],
    );
    return res.rows;
  }

  private async loadActiveProfiles(
    client: { query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }> },
    organizationId: string,
  ): Promise<ProfileRow[]> {
    const res = await client.query<ProfileRow>(
      `SELECT p.id, p.employee_code, p.name, p.role::text AS role, p.title, p.manager_id,
              (SELECT m.team_id FROM team_memberships m WHERE m.employee_id = p.id AND m.left_at IS NULL LIMIT 1) AS team_id,
              (SELECT t.manager_id FROM team_memberships m JOIN teams t ON t.id = m.team_id WHERE m.employee_id = p.id AND m.left_at IS NULL LIMIT 1) AS team_manager_id,
              p.weekly_capacity_minutes, p.planned_leave_minutes,
              p.availability::text, p.experience_years::float8 AS experience_years,
              COALESCE(ARRAY(SELECT es.skill FROM employee_skills es WHERE es.employee_id = p.id ORDER BY es.skill), '{}') AS skills
       FROM profiles p
       WHERE p.organization_id = $1 AND p.is_active = true
       ORDER BY p.name`,
      [organizationId],
    );
    return res.rows;
  }

  private getRemainingMinutes(task: TaskRow): number | null {
    if (task.estimated_minutes === null || task.estimated_minutes <= 0) {
      return null;
    }
    return Math.max(
      0,
      Math.round((task.estimated_minutes * (100 - task.progress_percent)) / 100),
    );
  }

  private canMutateTask(actor: AuthenticatedActor, task: TaskRow, teamManagerId?: string | null): boolean {
    if (actor.role === 'cto') return true;
    if (actor.role === 'manager') {
      return (
        task.owner_id === actor.profileId ||
        task.assignee_id === actor.profileId ||
        (task.team_id !== null && actor.managedTeamIds.includes(task.team_id)) ||
        teamManagerId === actor.profileId
      );
    }
    if (actor.role === 'team_lead') {
      return (
        task.owner_id === actor.profileId ||
        task.assignee_id === actor.profileId ||
        (task.team_id !== null && task.team_id === actor.teamId)
      );
    }
    return task.assignee_id === actor.profileId || task.owner_id === actor.profileId;
  }

  async getDeliveryRisks(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const [calendar, tasks, profiles, depsRes] = await Promise.all([
        this.loadOrgCalendar(client, actor.organizationId),
        this.loadAuthorizedTasks(client, actor.organizationId),
        this.loadActiveProfiles(client, actor.organizationId),
        client.query<{ task_id: string; depends_on_task_id: string; blocker_status: string | null }>(
          `SELECT td.task_id, td.depends_on_task_id, bt.status::text AS blocker_status
           FROM task_dependencies td
           JOIN tasks t ON t.id = td.task_id
           LEFT JOIN tasks bt ON bt.id = td.depends_on_task_id
           WHERE t.organization_id = $1`,
          [actor.organizationId],
        ),
      ]);

      const parentIds = new Set(
        tasks.map((t) => t.parent_task_id).filter((id): id is string => Boolean(id)),
      );
      const profileMap = new Map(profiles.map((p) => [p.id, p]));
      const unmetDepsByTask = new Map<string, number>();
      for (const d of depsRes.rows) {
        if (d.blocker_status && d.blocker_status !== 'completed') {
          unmetDepsByTask.set(d.task_id, (unmetDepsByTask.get(d.task_id) ?? 0) + 1);
        }
      }

      // Sum total competing remaining effort per assignee (countable tasks only)
      const totalAllocatedByAssignee = new Map<string, number>();
      for (const t of tasks) {
        if (parentIds.has(t.id) || t.status === 'completed' || !t.assignee_id) continue;
        const rem = this.getRemainingMinutes(t);
        if (rem !== null) {
          totalAllocatedByAssignee.set(
            t.assignee_id,
            (totalAllocatedByAssignee.get(t.assignee_id) ?? 0) + rem,
          );
        }
      }

      const today = new Date();
      const workDaysPerWeek = Math.max(1, calendar.workingDays.length);
      const forecasts = tasks
        .filter((t) => !parentIds.has(t.id) && t.status !== 'completed')
        .map((t) => {
          const remainingMinutes = this.getRemainingMinutes(t);
          const unmetDepCount = unmetDepsByTask.get(t.id) ?? 0;
          const assignee = t.assignee_id ? profileMap.get(t.assignee_id) : undefined;
          const due = t.due_date ? new Date(`${t.due_date}T23:59:59`) : null;
          const workingDaysLeft = due
            ? countWorkingDaysBetween(today, due, calendar.workingDays)
            : null;
          const isOverdue = due !== null && due < new Date(today.toDateString());

          let availableCapacityMinutes: number | null = null;
          let competingMinutes = 0;
          if (assignee && workingDaysLeft !== null) {
            const netWeekly = Math.max(
              0,
              assignee.weekly_capacity_minutes - assignee.planned_leave_minutes,
            );
            const dailyCap = netWeekly / workDaysPerWeek;
            const grossHorizonCap = Math.round(dailyCap * workingDaysLeft);
            const totalAssigned = totalAllocatedByAssignee.get(assignee.id) ?? 0;
            competingMinutes = Math.max(0, totalAssigned - (remainingMinutes ?? 0));
            availableCapacityMinutes = Math.max(0, grossHorizonCap - competingMinutes);
          }

          let riskCategory: RiskCategory = 'On Track';
          let reason = 'Estimated capacity and schedule support on-time delivery.';
          let capacityShortageMinutes = 0;
          let dataLimitation: string | null = null;

          if (isOverdue) {
            riskCategory = 'Overdue';
            reason = `Task passed due date (${t.due_date}) and remains ${t.status.replace('_', ' ')}.`;
            if (remainingMinutes !== null && availableCapacityMinutes !== null) {
              capacityShortageMinutes = Math.max(0, remainingMinutes - availableCapacityMinutes);
            }
          } else if (t.status === 'blocked' || unmetDepCount > 0) {
            riskCategory = 'Blocked';
            reason =
              t.status === 'blocked'
                ? `Blocked: ${t.blocker_reason ?? 'Active blocker reported.'}`
                : `Waiting on ${unmetDepCount} incomplete upstream dependency task(s).`;
          } else if (remainingMinutes === null || workingDaysLeft === null || !assignee) {
            riskCategory = 'Insufficient Data';
            const missing: string[] = [];
            if (remainingMinutes === null) missing.push('estimated effort');
            if (workingDaysLeft === null) missing.push('due date');
            if (!assignee) missing.push('assignee capacity');
            dataLimitation = `Missing ${missing.join(', ')}.`;
            reason = `Insufficient Data: ${dataLimitation} Forecast cannot be calculated reliably.`;
          } else {
            capacityShortageMinutes = Math.max(0, remainingMinutes - availableCapacityMinutes!);
            if (capacityShortageMinutes > 0) {
              riskCategory = 'At Risk';
              reason = `Remaining ${Math.round(remainingMinutes / 60 * 10) / 10}h exceeds available ${Math.round(availableCapacityMinutes! / 60 * 10) / 10}h before ${t.due_date} (shortage ${Math.round(capacityShortageMinutes / 60 * 10) / 10}h).`;
            } else if (workingDaysLeft <= 2 && t.progress_percent < 75) {
              riskCategory = 'Attention Required';
              reason = `Due in ${workingDaysLeft} working day(s) at ${t.progress_percent}% progress.`;
            }
          }

          return {
            taskId: t.id,
            taskCode: t.task_code,
            title: t.title,
            status: t.status,
            priority: t.priority,
            dueDate: t.due_date,
            progressPercent: t.progress_percent,
            assigneeId: t.assignee_id,
            assigneeName: t.assignee_name ?? 'Unassigned',
            projectId: t.project_id,
            projectName: t.project_name ?? 'General',
            teamId: t.team_id,
            teamName: t.team_name ?? 'Cross-Team',
            riskCategory,
            reason,
            remainingMinutes,
            availableCapacityMinutes,
            competingMinutes,
            capacityShortageMinutes,
            unmetDependencyCount: unmetDepCount,
            workingDaysLeft,
            dataLimitation,
          };
        });

      const summary = {
        onTrack: forecasts.filter((f) => f.riskCategory === 'On Track').length,
        attentionRequired: forecasts.filter((f) => f.riskCategory === 'Attention Required').length,
        atRisk: forecasts.filter((f) => f.riskCategory === 'At Risk').length,
        blocked: forecasts.filter((f) => f.riskCategory === 'Blocked').length,
        overdue: forecasts.filter((f) => f.riskCategory === 'Overdue').length,
        insufficientData: forecasts.filter((f) => f.riskCategory === 'Insufficient Data').length,
        totalEvaluated: forecasts.length,
      };

      // Project aggregation without parent-child double-counting
      const projectMap = new Map<
        string,
        { projectId: string; projectName: string; total: number; atRiskOrBlocked: number; overdue: number; onTrack: number }
      >();
      for (const f of forecasts) {
        const pid = f.projectId ?? 'unassigned';
        const entry = projectMap.get(pid) ?? {
          projectId: pid,
          projectName: f.projectName,
          total: 0,
          atRiskOrBlocked: 0,
          overdue: 0,
          onTrack: 0,
        };
        entry.total += 1;
        if (f.riskCategory === 'On Track') entry.onTrack += 1;
        if (f.riskCategory === 'Overdue') entry.overdue += 1;
        if (f.riskCategory === 'At Risk' || f.riskCategory === 'Blocked') {
          entry.atRiskOrBlocked += 1;
        }
        projectMap.set(pid, entry);
      }

      return {
        generatedAt: new Date().toISOString(),
        timezone: calendar.timezone,
        summary,
        projectForecasts: Array.from(projectMap.values()),
        forecasts,
      };
    });
  }

  async getTaskForecast(actor: AuthenticatedActor, taskId: string) {
    const all = await this.getDeliveryRisks(actor);
    const match = all.forecasts.find((f) => f.taskId === taskId);
    if (!match) {
      throw new NotFoundException('Task forecast not found or task is completed/archived.');
    }
    return match;
  }

  async getActions(actor: AuthenticatedActor) {
    const riskData = await this.getDeliveryRisks(actor);
    return this.db.withActorTransaction(actor, async (client) => {
      const [tasks, profiles, depsRes, approvalsRes] = await Promise.all([
        this.loadAuthorizedTasks(client, actor.organizationId),
        this.loadActiveProfiles(client, actor.organizationId),
        client.query<{ task_id: string; depends_on_task_id: string }>(
          `SELECT td.task_id, td.depends_on_task_id
           FROM task_dependencies td
           JOIN tasks t ON t.id = td.task_id
           WHERE t.organization_id = $1`,
          [actor.organizationId],
        ),
        actor.role === 'cto'
          ? client.query<{ id: string; title: string; requested_by: string | null }>(
              `SELECT sa.id, sa.title, p.name AS requested_by
               FROM strategic_approvals sa
               LEFT JOIN profiles p ON p.id = sa.requested_by_id
               WHERE sa.organization_id = $1 AND sa.status = 'pending'`,
              [actor.organizationId],
            )
          : Promise.resolve({ rows: [] as { id: string; title: string; requested_by: string | null }[] }),
      ]);

      const nowIso = new Date().toISOString();
      const insights: IntelligenceInsight[] = [];
      const seenKeys = new Set<string>();
      const taskMap = new Map(tasks.map((t) => [t.id, t]));
      const profileMap = new Map(profiles.map((p) => [p.id, p]));

      const pushUnique = (key: string, item: IntelligenceInsight) => {
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        insights.push(item);
      };

      // 1. High-impact blocking dependencies
      const downstreamCount = new Map<string, number>();
      for (const d of depsRes.rows) {
        if (taskMap.has(d.depends_on_task_id)) {
          downstreamCount.set(
            d.depends_on_task_id,
            (downstreamCount.get(d.depends_on_task_id) ?? 0) + 1,
          );
        }
      }
      for (const [blockerId, count] of downstreamCount.entries()) {
        const blocker = taskMap.get(blockerId);
        if (!blocker || blocker.status === 'completed') continue;
        if (blocker.status === 'blocked' || count >= 2) {
          const canEdit = this.canMutateTask(
            actor,
            blocker,
            blocker.assignee_id ? profileMap.get(blocker.assignee_id)?.team_manager_id : null,
          );
          pushUnique(`dep-${blocker.id}`, {
            id: `act-dep-${blocker.id}`,
            category: 'Dependency Bottleneck',
            severity: blocker.status === 'blocked' ? 'critical' : 'high',
            title: `Resolve ${blocker.task_code} dependency`,
            explanation: `Currently blocking ${count} downstream task(s). ${blocker.blocker_reason ?? 'Downstream work cannot start until this task completes.'}`,
            affectedResource: { type: 'task', id: blocker.id, label: `${blocker.task_code}: ${blocker.title}` },
            responsiblePerson: {
              id: blocker.assignee_id,
              name: blocker.assignee_name ?? blocker.owner_name ?? 'Owner',
              role: blocker.assignee_id ? (profileMap.get(blocker.assignee_id)?.role ?? null) : null,
            },
            supportingMetric: `${count} downstream task(s) impacted`,
            recommendedAction: 'Inspect dependency impact map and resolve blocker or reassign.',
            actionRoute: `/task/${blocker.id}`,
            canExecute: canEdit,
            requiredPermission: 'Task owner/assignee or authorized manager',
            generatedAt: nowIso,
            dataFreshness: 'Live PostgreSQL snapshot',
            dataLimitation: null,
          });
        }
      }

      // 2. Delivery risks (Overdue, Blocked, At Risk)
      for (const f of riskData.forecasts) {
        const task = taskMap.get(f.taskId);
        if (!task) continue;
        const canEdit = this.canMutateTask(
          actor,
          task,
          task.assignee_id ? profileMap.get(task.assignee_id)?.team_manager_id : null,
        );
        if (f.riskCategory === 'Overdue') {
          pushUnique(`overdue-${f.taskId}`, {
            id: `act-overdue-${f.taskId}`,
            category: 'Overdue Delivery',
            severity: f.priority === 'critical' || f.priority === 'high' ? 'critical' : 'high',
            title: `Overdue: ${f.taskCode} — ${f.title}`,
            explanation: `${f.reason} Assigned to ${f.assigneeName}.`,
            affectedResource: { type: 'task', id: f.taskId, label: f.title },
            responsiblePerson: { id: f.assigneeId, name: f.assigneeName, role: null },
            supportingMetric: `Due ${f.dueDate}`,
            recommendedAction: 'Review scope, unblock execution, or rebalance workload.',
            actionRoute: `/task/${f.taskId}`,
            canExecute: canEdit,
            requiredPermission: 'Task assignee or authorized lead/manager',
            generatedAt: nowIso,
            dataFreshness: 'Live PostgreSQL snapshot',
            dataLimitation: f.dataLimitation,
          });
        } else if (f.riskCategory === 'At Risk' && f.capacityShortageMinutes > 0) {
          pushUnique(`risk-${f.taskId}`, {
            id: `act-risk-${f.taskId}`,
            category: 'Capacity Shortage',
            severity: 'high',
            title: `Capacity risk on ${f.taskCode}`,
            explanation: f.reason,
            affectedResource: { type: 'task', id: f.taskId, label: f.title },
            responsiblePerson: { id: f.assigneeId, name: f.assigneeName, role: null },
            supportingMetric: `Shortage ${Math.round((f.capacityShortageMinutes / 60) * 10) / 10}h`,
            recommendedAction: 'Run What-If Assignment Simulator to compare eligible assignees.',
            actionRoute: `/task/${f.taskId}`,
            canExecute: actor.role !== 'member' && canEdit,
            requiredPermission: 'Team Lead, Manager, or CTO',
            generatedAt: nowIso,
            dataFreshness: 'Live PostgreSQL snapshot',
            dataLimitation: f.dataLimitation,
          });
        }
      }

      // 3. Pending reviews & rework
      for (const t of tasks) {
        if (t.status === 'in_review') {
          const canReview = actor.role !== 'member' && t.assignee_id !== actor.profileId;
          pushUnique(`review-${t.id}`, {
            id: `act-review-${t.id}`,
            category: 'Pending Review',
            severity: t.priority === 'critical' ? 'high' : 'medium',
            title: `Review pending: ${t.task_code}`,
            explanation: `${t.title} is awaiting review decision from an authorized reviewer.`,
            affectedResource: { type: 'task', id: t.id, label: t.title },
            responsiblePerson: { id: t.owner_id, name: t.owner_name ?? 'Reviewer', role: null },
            supportingMetric: `Assigned to ${t.assignee_name ?? 'Unassigned'}`,
            recommendedAction: 'Open review queue to approve or request rework.',
            actionRoute: `/task/${t.id}`,
            canExecute: canReview,
            requiredPermission: 'Authorized non-self reviewer',
            generatedAt: nowIso,
            dataFreshness: 'Live PostgreSQL snapshot',
            dataLimitation: null,
          });
        } else if (t.status === 'rework_required' && t.assignee_id === actor.profileId) {
          pushUnique(`rework-${t.id}`, {
            id: `act-rework-${t.id}`,
            category: 'Rework Required',
            severity: 'high',
            title: `Address rework: ${t.task_code}`,
            explanation: `${t.title} was returned for rework and needs your updates before resubmission.`,
            affectedResource: { type: 'task', id: t.id, label: t.title },
            responsiblePerson: { id: actor.profileId, name: actor.name, role: actor.role },
            supportingMetric: `Progress ${t.progress_percent}%`,
            recommendedAction: 'Inspect review feedback and resume task execution.',
            actionRoute: `/task/${t.id}`,
            canExecute: true,
            requiredPermission: 'Task assignee',
            generatedAt: nowIso,
            dataFreshness: 'Live PostgreSQL snapshot',
            dataLimitation: null,
          });
        } else if (!t.assignee_id && (t.priority === 'critical' || t.priority === 'high') && t.status !== 'completed') {
          pushUnique(`unassigned-${t.id}`, {
            id: `act-unassigned-${t.id}`,
            category: 'Unassigned Priority Task',
            severity: t.priority === 'critical' ? 'critical' : 'medium',
            title: `Assign ${t.priority} task ${t.task_code}`,
            explanation: `${t.title} has no accountable assignee.`,
            affectedResource: { type: 'task', id: t.id, label: t.title },
            responsiblePerson: { id: t.owner_id, name: t.owner_name ?? 'Owner', role: null },
            supportingMetric: `Priority: ${t.priority}`,
            recommendedAction: 'Use What-If Simulator to select an eligible assignee.',
            actionRoute: `/task/${t.id}`,
            canExecute: actor.role !== 'member',
            requiredPermission: 'Team Lead, Manager, or CTO',
            generatedAt: nowIso,
            dataFreshness: 'Live PostgreSQL snapshot',
            dataLimitation: null,
          });
        }
      }

      // 4. Strategic approvals (CTO only)
      for (const sa of approvalsRes.rows) {
        pushUnique(`approval-${sa.id}`, {
          id: `act-approval-${sa.id}`,
          category: 'Strategic Approval',
          severity: 'high',
          title: `Approve: ${sa.title}`,
          explanation: `Strategic approval requested by ${sa.requested_by ?? 'Management'}.`,
          affectedResource: { type: 'project', id: sa.id, label: sa.title },
          responsiblePerson: { id: actor.profileId, name: actor.name, role: 'cto' },
          supportingMetric: 'Pending CTO decision',
          recommendedAction: 'Review strategic approval in CTO Command Center.',
          actionRoute: '/(cto)',
          canExecute: actor.role === 'cto',
          requiredPermission: 'CTO',
          generatedAt: nowIso,
          dataFreshness: 'Live PostgreSQL snapshot',
          dataLimitation: null,
        });
      }

      insights.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);

      return {
        generatedAt: nowIso,
        totalCount: insights.length,
        actions: insights,
      };
    });
  }

  async simulateAssignment(actor: AuthenticatedActor, dto: AssignmentSimulationDto) {
    if (actor.role === 'member') {
      throw new ForbiddenException('Members cannot run team assignment simulations.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const [tasks, profiles] = await Promise.all([
        this.loadAuthorizedTasks(client, actor.organizationId),
        this.loadActiveProfiles(client, actor.organizationId),
      ]);

      let task: TaskRow | undefined;
      if (dto.taskId) {
        task = tasks.find((t) => t.id === dto.taskId);
        if (!task) {
          throw new NotFoundException('Task not found or not accessible.');
        }
        if (dto.expectedVersion !== undefined && task.version !== dto.expectedVersion) {
          throw new ConflictException(
            `Task version mismatch (expected ${dto.expectedVersion}, actual ${task.version}). Refresh before applying.`,
          );
        }
      }

      const requiredMinutes =
        dto.estimatedMinutes ?? (task ? this.getRemainingMinutes(task) ?? 240 : 240);
      const dueDateStr = dto.dueDate ?? task?.due_date ?? null;
      const requiredSkills = (dto.requiredSkills ?? []).map((s) => s.toLowerCase().trim()).filter(Boolean);
      const targetTeamId = dto.teamId ?? task?.team_id ?? null;

      // Filter eligible profiles according to strict hierarchy
      const eligible = profiles.filter((p) => {
        if (dto.candidateIds?.length && !dto.candidateIds.includes(p.id)) {
          return false;
        }
        if (actor.role === 'team_lead') {
          return p.team_id === actor.teamId || p.id === actor.profileId;
        }
        if (actor.role === 'manager') {
          const inManagedTeam = p.team_id !== null && actor.managedTeamIds.includes(p.team_id);
          return inManagedTeam || p.manager_id === actor.profileId || p.id === actor.profileId;
        }
        if (targetTeamId && p.team_id && p.team_id !== targetTeamId && p.role === 'member') {
          return false;
        }
        return true;
      });

      const parentIds = new Set(
        tasks.map((t) => t.parent_task_id).filter((id): id is string => Boolean(id)),
      );

      // Compute baseline allocated minutes per employee (excluding the simulated task's existing allocation)
      const baselineMinutesByEmp = new Map<string, number>();
      for (const t of tasks) {
        if (parentIds.has(t.id) || t.status === 'completed' || !t.assignee_id) continue;
        if (task && t.id === task.id) continue; // Remove existing allocation when reassigning
        const rem = this.getRemainingMinutes(t);
        if (rem !== null) {
          baselineMinutesByEmp.set(
            t.assignee_id,
            (baselineMinutesByEmp.get(t.assignee_id) ?? 0) + rem,
          );
        }
      }

      const calendar = await this.loadOrgCalendar(client, actor.organizationId);
      const workingDaysLeft = dueDateStr
        ? countWorkingDaysBetween(new Date(), new Date(`${dueDateStr}T23:59:59`), calendar.workingDays)
        : null;

      const candidates = eligible.map((p) => {
        const availableMinutes = Math.max(0, p.weekly_capacity_minutes - p.planned_leave_minutes);
        const baselineAllocated = baselineMinutesByEmp.get(p.id) ?? 0;
        const currentAllocated =
          task && task.assignee_id === p.id
            ? baselineAllocated + (this.getRemainingMinutes(task) ?? 0)
            : baselineAllocated;

        const currentUtilizationPercent =
          availableMinutes > 0 ? Math.round((currentAllocated / availableMinutes) * 100) : 100;

        const projectedAllocated = baselineAllocated + requiredMinutes;
        const projectedUtilizationPercent =
          availableMinutes > 0 ? Math.round((projectedAllocated / availableMinutes) * 100) : 100;

        const remainingCapacityMinutes = Math.max(0, availableMinutes - projectedAllocated);
        const capacityShortageMinutes = Math.max(0, projectedAllocated - availableMinutes);
        const wouldExceedCapacity = availableMinutes === 0 || projectedUtilizationPercent > 100;

        let skillMatchPercent: number | null = null;
        if (requiredSkills.length > 0) {
          const empSkills = new Set(p.skills.map((s) => s.toLowerCase()));
          const matched = requiredSkills.filter((s) => empSkills.has(s)).length;
          skillMatchPercent = Math.round((matched / requiredSkills.length) * 100);
        }

        const deadlineFeasible =
          workingDaysLeft === null
            ? null
            : availableMinutes > 0 &&
              (availableMinutes / Math.max(1, calendar.workingDays.length)) * workingDaysLeft >=
                requiredMinutes;

        const explanationParts: string[] = [];
        if (p.availability === 'on_leave') {
          explanationParts.push('Currently marked on leave.');
        }
        if (wouldExceedCapacity) {
          explanationParts.push(
            `Projected utilization reaches ${projectedUtilizationPercent}% (shortage ${Math.round((capacityShortageMinutes / 60) * 10) / 10}h).`,
          );
        } else {
          explanationParts.push(
            `Fits within capacity (${projectedUtilizationPercent}% projected utilization, ${Math.round((remainingCapacityMinutes / 60) * 10) / 10}h remaining).`,
          );
        }
        if (skillMatchPercent !== null) {
          explanationParts.push(`Skill match: ${skillMatchPercent}%.`);
        }

        return {
          employeeId: p.id,
          employeeCode: p.employee_code,
          name: p.name,
          role: p.role,
          title: p.title,
          availability: p.availability,
          isCurrentAssignee: task?.assignee_id === p.id,
          availableCapacityMinutes: availableMinutes,
          baselineAllocatedMinutes: baselineAllocated,
          projectedAllocatedMinutes: projectedAllocated,
          currentUtilizationPercent,
          projectedUtilizationPercent,
          remainingCapacityMinutes,
          capacityShortageMinutes,
          wouldExceedCapacity,
          skillMatchPercent,
          deadlineFeasible,
          explanation: explanationParts.join(' '),
        };
      });

      candidates.sort((a, b) => {
        if (a.wouldExceedCapacity !== b.wouldExceedCapacity) {
          return a.wouldExceedCapacity ? 1 : -1;
        }
        if ((b.skillMatchPercent ?? -1) !== (a.skillMatchPercent ?? -1)) {
          return (b.skillMatchPercent ?? -1) - (a.skillMatchPercent ?? -1);
        }
        return a.projectedUtilizationPercent - b.projectedUtilizationPercent;
      });

      return {
        readOnlySimulation: true,
        taskId: task?.id ?? null,
        taskCode: task?.task_code ?? null,
        requiredMinutes,
        dueDate: dueDateStr,
        candidates,
      };
    });
  }

  async getDependencyImpact(actor: AuthenticatedActor, taskId: string) {
    return this.db.withActorTransaction(actor, async (client) => {
      const tasks = await this.loadAuthorizedTasks(client, actor.organizationId);
      const taskMap = new Map(tasks.map((t) => [t.id, t]));
      const root = taskMap.get(taskId);
      if (!root) {
        throw new NotFoundException('Task not found or not accessible.');
      }

      // Fetch dependency edges in organization; mask any task ID absent from taskMap (unauthorized team)
      const edgesRes = await client.query<{ task_id: string; depends_on_task_id: string }>(
        `SELECT td.task_id, td.depends_on_task_id
         FROM task_dependencies td
         JOIN tasks t ON t.id = td.task_id
         WHERE t.organization_id = $1`,
        [actor.organizationId],
      );

      const downstreamByBlocker = new Map<string, string[]>();
      const upstreamByTask = new Map<string, string[]>();
      for (const e of edgesRes.rows) {
        const dList = downstreamByBlocker.get(e.depends_on_task_id) ?? [];
        dList.push(e.task_id);
        downstreamByBlocker.set(e.depends_on_task_id, dList);

        const uList = upstreamByTask.get(e.task_id) ?? [];
        uList.push(e.depends_on_task_id);
        upstreamByTask.set(e.task_id, uList);
      }

      // Cycle-safe BFS downstream
      const visited = new Set<string>([taskId]);
      const queue: Array<{ id: string; depth: number }> = [{ id: taskId, depth: 0 }];
      const directDependents: Array<{
        id: string;
        taskCode: string;
        title: string;
        status: string;
        dueDate: string | null;
        projectName: string | null;
        masked: boolean;
      }> = [];
      const indirectDependents: typeof directDependents = [];

      while (queue.length > 0) {
        const current = queue.shift()!;
        const nextIds = downstreamByBlocker.get(current.id) ?? [];
        for (const nextId of nextIds) {
          if (visited.has(nextId)) continue;
          visited.add(nextId);
          const nextDepth = current.depth + 1;
          const visibleTask = taskMap.get(nextId);
          const node = visibleTask
            ? {
                id: visibleTask.id,
                taskCode: visibleTask.task_code,
                title: visibleTask.title,
                status: visibleTask.status,
                dueDate: visibleTask.due_date,
                projectName: visibleTask.project_name,
                masked: false,
              }
            : {
                id: `masked-${nextDepth}-${directDependents.length + indirectDependents.length}`,
                taskCode: 'EXT',
                title: 'External Team Dependency',
                status: 'restricted',
                dueDate: null,
                projectName: null,
                masked: true,
              };

          if (nextDepth === 1) {
            directDependents.push(node);
          } else {
            indirectDependents.push(node);
          }

          // Only traverse further through authorized visible nodes to avoid leaking hidden graph structure
          if (visibleTask && nextDepth < 10) {
            queue.push({ id: nextId, depth: nextDepth });
          }
        }
      }

      const upstreamBlockers = (upstreamByTask.get(taskId) ?? []).map((upId) => {
        const up = taskMap.get(upId);
        return up
          ? {
              id: up.id,
              taskCode: up.task_code,
              title: up.title,
              status: up.status,
              dueDate: up.due_date,
              masked: false,
            }
          : {
              id: 'masked-upstream',
              taskCode: 'EXT',
              title: 'External Team Dependency',
              status: 'restricted',
              dueDate: null,
              masked: true,
            };
      });

      const blockedHours =
        root.status === 'blocked'
          ? Math.max(0, Math.round((Date.now() - new Date(root.updated_at).getTime()) / 3600000))
          : null;

      return {
        rootTask: {
          id: root.id,
          taskCode: root.task_code,
          title: root.title,
          status: root.status,
          blockerReason: root.blocker_reason,
          blockedHours,
          ownerName: root.owner_name,
          assigneeName: root.assignee_name,
        },
        upstreamBlockers,
        directDependents,
        indirectDependents,
        totalImpactedCount: directDependents.length + indirectDependents.length,
        affectedProjects: Array.from(
          new Set(
            [...directDependents, ...indirectDependents]
              .map((d) => d.projectName)
              .filter((p): p is string => Boolean(p)),
          ),
        ),
      };
    });
  }

  async getDelegationTrace(actor: AuthenticatedActor, taskId: string) {
    return this.db.withActorTransaction(actor, async (client) => {
      const [tasks, profiles] = await Promise.all([
        this.loadAuthorizedTasks(client, actor.organizationId),
        this.loadActiveProfiles(client, actor.organizationId),
      ]);
      const taskMap = new Map(tasks.map((t) => [t.id, t]));
      const profileMap = new Map(profiles.map((p) => [p.id, p]));

      const target = taskMap.get(taskId);
      if (!target) {
        throw new NotFoundException('Task not found or not accessible.');
      }

      // Walk up to highest visible ancestor
      let root = target;
      const seenUp = new Set<string>([root.id]);
      while (root.parent_task_id && taskMap.has(root.parent_task_id) && !seenUp.has(root.parent_task_id)) {
        root = taskMap.get(root.parent_task_id)!;
        seenUp.add(root.id);
      }

      const childrenByParent = new Map<string, TaskRow[]>();
      for (const t of tasks) {
        if (t.parent_task_id && taskMap.has(t.parent_task_id)) {
          const list = childrenByParent.get(t.parent_task_id) ?? [];
          list.push(t);
          childrenByParent.set(t.parent_task_id, list);
        }
      }

      const visited = new Set<string>();
      const buildNode = (node: TaskRow): Record<string, unknown> => {
        visited.add(node.id);
        const rawChildren = (childrenByParent.get(node.id) ?? []).filter((c) => !visited.has(c.id));
        const children = rawChildren.map(buildNode);
        const assignee = node.assignee_id ? profileMap.get(node.assignee_id) : undefined;
        return {
          id: node.id,
          taskCode: node.task_code,
          title: node.title,
          status: node.status,
          priority: node.priority,
          dueDate: node.due_date,
          progressPercent: node.progress_percent,
          estimatedMinutes: node.estimated_minutes,
          remainingMinutes: this.getRemainingMinutes(node),
          assignedRole: assignee?.role ?? null,
          assignedEmployee: node.assignee_name ?? 'Unassigned',
          isBlocked: node.status === 'blocked',
          blockerReason: node.blocker_reason,
          childCount: children.length,
          children,
        };
      };

      // Effort-weighted consolidated progress across leaf/eligible nodes
      const leafNodes: TaskRow[] = [];
      const collectLeaves = (node: TaskRow) => {
        const ch = childrenByParent.get(node.id) ?? [];
        if (ch.length === 0) {
          leafNodes.push(node);
        } else {
          ch.forEach(collectLeaves);
        }
      };
      collectLeaves(root);

      const estimatedLeaves = leafNodes.filter((l) => l.estimated_minutes && l.estimated_minutes > 0);
      const weightedProgressPercent =
        estimatedLeaves.length === leafNodes.length && estimatedLeaves.length > 0
          ? Math.round(
              estimatedLeaves.reduce((s, l) => s + l.estimated_minutes! * l.progress_percent, 0) /
                estimatedLeaves.reduce((s, l) => s + l.estimated_minutes!, 0),
            )
          : null;

      return {
        rootTaskId: root.id,
        focusedTaskId: taskId,
        weightedProgressPercent,
        hasIncompleteRequiredSubtasks: leafNodes.some((l) => l.status !== 'completed'),
        tree: buildNode(root),
      };
    });
  }

  async getReviewInsights(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const [tasks, reviewsRes] = await Promise.all([
        this.loadAuthorizedTasks(client, actor.organizationId),
        client.query<{
          task_id: string;
          decision: string;
          submitted_at: string | null;
          reviewed_at: string;
          reviewer_id: string;
        }>(
          `SELECT tr.task_id, tr.decision::text, tr.submitted_at::text, tr.reviewed_at::text, tr.reviewer_id
           FROM task_reviews tr
           JOIN tasks t ON t.id = tr.task_id
           WHERE tr.organization_id = $1 AND t.is_archived = false
           ORDER BY tr.reviewed_at ASC`,
          [actor.organizationId],
        ),
      ]);

      const taskMap = new Map(tasks.map((t) => [t.id, t]));
      const pendingTasks = tasks.filter((t) => t.status === 'in_review');
      const nowMs = Date.now();
      const pendingWaitHours = pendingTasks
        .map((t) => Math.max(0, (nowMs - new Date(t.updated_at).getTime()) / 3600000))
        .sort((a, b) => a - b);

      const avgPendingWaitHours =
        pendingWaitHours.length > 0
          ? Math.round((pendingWaitHours.reduce((s, v) => s + v, 0) / pendingWaitHours.length) * 10) / 10
          : null;
      const medianPendingWaitHours =
        pendingWaitHours.length > 0
          ? Math.round(pendingWaitHours[Math.floor(pendingWaitHours.length / 2)] * 10) / 10
          : null;
      const oldestPendingWaitHours =
        pendingWaitHours.length > 0
          ? Math.round(pendingWaitHours[pendingWaitHours.length - 1] * 10) / 10
          : null;

      // Cohort: tasks that have at least one completed review decision
      const reviewsByTask = new Map<string, typeof reviewsRes.rows>();
      for (const r of reviewsRes.rows) {
        if (!taskMap.has(r.task_id)) continue;
        const list = reviewsByTask.get(r.task_id) ?? [];
        list.push(r);
        reviewsByTask.set(r.task_id, list);
      }

      const reviewedTaskCohort = Array.from(reviewsByTask.values());
      const firstPassApproved = reviewedTaskCohort.filter(
        (list) => list[0]?.decision === 'approved',
      ).length;
      const firstPassApprovalRatePercent =
        reviewedTaskCohort.length > 0
          ? Math.round((firstPassApproved / reviewedTaskCohort.length) * 100)
          : null;

      const reworkCycles = reviewsRes.rows.filter(
        (r) => taskMap.has(r.task_id) && r.decision === 'rework_required',
      ).length;

      const turnaroundHours = reviewsRes.rows
        .filter((r) => taskMap.has(r.task_id) && r.submitted_at)
        .map((r) =>
          Math.max(
            0,
            (new Date(r.reviewed_at).getTime() - new Date(r.submitted_at!).getTime()) / 3600000,
          ),
        );
      const avgReviewTurnaroundHours =
        turnaroundHours.length > 0
          ? Math.round((turnaroundHours.reduce((s, v) => s + v, 0) / turnaroundHours.length) * 10) / 10
          : null;

      return {
        pendingQueueSize: pendingTasks.length,
        avgPendingWaitHours,
        medianPendingWaitHours,
        oldestPendingWaitHours,
        reviewedCohortCount: reviewedTaskCohort.length,
        firstPassApprovalRatePercent,
        reworkTaskCount: tasks.filter((t) => t.status === 'rework_required').length,
        totalReworkCycles: reworkCycles,
        avgReviewTurnaroundHours,
        pendingReviews: pendingTasks.map((t) => ({
          taskId: t.id,
          taskCode: t.task_code,
          title: t.title,
          priority: t.priority,
          assigneeName: t.assignee_name ?? 'Unassigned',
          waitingHours: Math.max(
            0,
            Math.round(((nowMs - new Date(t.updated_at).getTime()) / 3600000) * 10) / 10,
          ),
        })),
      };
    });
  }

  async getFocusPlan(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const [calendar, tasks, profiles, depsRes, timerRes] = await Promise.all([
        this.loadOrgCalendar(client, actor.organizationId),
        this.loadAuthorizedTasks(client, actor.organizationId),
        this.loadActiveProfiles(client, actor.organizationId),
        client.query<{ task_id: string; depends_on_task_id: string; blocker_status: string | null }>(
          `SELECT td.task_id, td.depends_on_task_id, bt.status::text AS blocker_status
           FROM task_dependencies td
           JOIN tasks t ON t.id = td.task_id
           LEFT JOIN tasks bt ON bt.id = td.depends_on_task_id
           WHERE t.organization_id = $1`,
          [actor.organizationId],
        ),
        client.query<{ task_id: string; status: string; accumulated_seconds: number }>(
          `SELECT task_id, status::text, accumulated_seconds
           FROM work_sessions WHERE employee_id = $1 AND status IN ('active', 'paused') LIMIT 1`,
          [actor.profileId],
        ),
      ]);

      const selfProfile = profiles.find((p) => p.id === actor.profileId);
      const workDaysCount = Math.max(1, calendar.workingDays.length);
      const dailyCapacityMinutes = selfProfile
        ? Math.round(
            Math.max(0, selfProfile.weekly_capacity_minutes - selfProfile.planned_leave_minutes) /
              workDaysCount,
          )
        : calendar.standardWorkingHours * 60;

      const unmetDeps = new Set<string>();
      for (const d of depsRes.rows) {
        if (d.blocker_status && d.blocker_status !== 'completed') {
          unmetDeps.add(d.task_id);
        }
      }

      const myTasks = tasks.filter(
        (t) => t.assignee_id === actor.profileId && t.status !== 'completed',
      );
      const waitingOnDependencies = myTasks.filter(
        (t) => t.status === 'blocked' || unmetDeps.has(t.id),
      );
      const actionable = myTasks
        .filter((t) => t.status !== 'blocked' && !unmetDeps.has(t.id) && t.status !== 'in_review')
        .sort((a, b) => {
          // Rework first, then priority, then due date
          if ((a.status === 'rework_required') !== (b.status === 'rework_required')) {
            return a.status === 'rework_required' ? -1 : 1;
          }
          const pa = PRIORITY_RANK[a.priority] ?? 0;
          const pb = PRIORITY_RANK[b.priority] ?? 0;
          if (pb !== pa) return pb - pa;
          return (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31');
        });

      let allocatedToday = 0;
      const focusBlocks = actionable.slice(0, 6).map((t) => {
        const rem = this.getRemainingMinutes(t) ?? 120;
        const planned = Math.min(rem, Math.max(60, dailyCapacityMinutes - allocatedToday));
        allocatedToday = Math.min(dailyCapacityMinutes, allocatedToday + planned);
        const reasons: string[] = [];
        if (t.status === 'rework_required') reasons.push('Returned for rework');
        if (t.priority === 'critical' || t.priority === 'high') reasons.push(`${t.priority} priority`);
        if (t.due_date) reasons.push(`Due ${t.due_date}`);
        return {
          taskId: t.id,
          taskCode: t.task_code,
          title: t.title,
          priority: t.priority,
          status: t.status,
          dueDate: t.due_date,
          remainingMinutes: this.getRemainingMinutes(t),
          suggestedFocusMinutes: planned,
          reason: reasons.join(' • ') || 'Prioritized active assignment',
        };
      });

      const activeTimer = timerRes.rows[0] ?? null;
      return {
        generatedAt: new Date().toISOString(),
        dailyCapacityMinutes,
        plannedFocusMinutes: allocatedToday,
        remainingDailyCapacityMinutes: Math.max(0, dailyCapacityMinutes - allocatedToday),
        hasScheduleLimitation: true,
        scheduleNote:
          'Prioritized focus blocks are derived from approved company working hours and task urgency; external meetings/calendar events are not synced.',
        activeTimer,
        recommendedNextTask: focusBlocks[0] ?? null,
        focusBlocks,
        waitingOnDependencies: waitingOnDependencies.map((t) => ({
          taskId: t.id,
          taskCode: t.task_code,
          title: t.title,
          blockerReason: t.blocker_reason ?? 'Waiting on upstream dependency',
        })),
      };
    });
  }

  async getDailyBrief(actor: AuthenticatedActor) {
    const [risks, actions, reviews, focus] = await Promise.all([
      this.getDeliveryRisks(actor),
      this.getActions(actor),
      this.getReviewInsights(actor),
      this.getFocusPlan(actor),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      role: actor.role,
      greeting: `Good day, ${actor.name}`,
      highlights:
        actor.role === 'cto'
          ? [
              `${risks.summary.atRisk + risks.summary.overdue} deliverable(s) at risk or overdue across projects.`,
              `${risks.summary.blocked} blocked item(s) requiring attention.`,
              `${actions.actions.filter((a) => a.category === 'Strategic Approval').length} strategic approval(s) pending.`,
            ]
          : actor.role === 'manager'
            ? [
                `${risks.summary.atRisk + risks.summary.overdue} team deliverable(s) at risk or overdue.`,
                `${reviews.pendingQueueSize} review(s) awaiting decision.`,
                `${focus.focusBlocks.length} personal priority item(s) in your My Work queue.`,
              ]
            : actor.role === 'team_lead'
              ? [
                  `${reviews.pendingQueueSize} team review(s) pending (${reviews.reworkTaskCount} in rework).`,
                  `${risks.summary.blocked} team blocker(s) active.`,
                  `${focus.focusBlocks.length} personal task(s) scheduled in focus plan.`,
                ]
              : [
                  `${focus.focusBlocks.length} actionable priority task(s) today.`,
                  `${focus.waitingOnDependencies.length} task(s) waiting on dependencies.`,
                  `Daily available capacity: ${Math.round((focus.dailyCapacityMinutes / 60) * 10) / 10}h.`,
                ],
      topActions: actions.actions.slice(0, 4),
    };
  }

  async getDailySummary(actor: AuthenticatedActor, dateStr?: string) {
    const targetDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      ? dateStr
      : new Date().toISOString().slice(0, 10);

    return this.db.withActorTransaction(actor, async (client) => {
      const [logsRes, sessionsRes, transitionsRes, tasks] = await Promise.all([
        client.query<{ task_id: string; logged_minutes: number; note: string | null; logged_at: string }>(
          `SELECT task_id, logged_minutes, note, logged_at::text
           FROM work_logs
           WHERE employee_id = $1 AND logged_at::date = $2::date`,
          [actor.profileId, targetDate],
        ),
        client.query<{ task_id: string; status: string; accumulated_seconds: number; started_at: string }>(
          `SELECT task_id, status::text, accumulated_seconds, started_at::text
           FROM work_sessions
           WHERE employee_id = $1 AND started_at::date = $2::date`,
          [actor.profileId, targetDate],
        ),
        client.query<{ task_id: string; from_status: string | null; to_status: string; reason: string | null; created_at: string }>(
          `SELECT task_id, from_status::text, to_status::text, reason, created_at::text
           FROM task_status_history
           WHERE actor_id = $1 AND created_at::date = $2::date`,
          [actor.profileId, targetDate],
        ),
        this.loadAuthorizedTasks(client, actor.organizationId),
      ]);

      const taskMap = new Map(tasks.map((t) => [t.id, t]));
      const completedToday = tasks.filter(
        (t) =>
          t.assignee_id === actor.profileId &&
          t.status === 'completed' &&
          t.completed_at?.slice(0, 10) === targetDate,
      );
      const totalLoggedMinutes = logsRes.rows.reduce((s, l) => s + l.logged_minutes, 0);
      const workedTaskIds = Array.from(
        new Set([
          ...logsRes.rows.map((l) => l.task_id),
          ...sessionsRes.rows.map((s) => s.task_id),
          ...transitionsRes.rows.map((tr) => tr.task_id),
        ]),
      );

      const draftLines: string[] = [
        `Work Summary (${targetDate}) — ${actor.name}`,
        `• Tasks worked on: ${workedTaskIds.length} | Completed today: ${completedToday.length}`,
        `• Recorded work logs: ${Math.round((totalLoggedMinutes / 60) * 10) / 10}h (${logsRes.rows.length} log entries)`,
        `• Reviews submitted: ${transitionsRes.rows.filter((t) => t.to_status === 'in_review').length} | Blockers reported: ${transitionsRes.rows.filter((t) => t.to_status === 'blocked').length}`,
      ];

      return {
        date: targetDate,
        completedTasks: completedToday.map((t) => ({ id: t.id, taskCode: t.task_code, title: t.title })),
        workedTasks: workedTaskIds
          .map((id) => taskMap.get(id))
          .filter((t): t is TaskRow => Boolean(t))
          .map((t) => ({ id: t.id, taskCode: t.task_code, title: t.title, status: t.status })),
        recordedMinutes: totalLoggedMinutes,
        workSessionsCount: sessionsRes.rows.length,
        reviewsSubmitted: transitionsRes.rows.filter((t) => t.to_status === 'in_review').length,
        blockersReported: transitionsRes.rows.filter((t) => t.to_status === 'blocked').length,
        suggestedDraftText: draftLines.join('\n'),
        sourceNote: 'Derived from server-authoritative work logs, sessions, and status history.',
      };
    });
  }

  async getEffortAnalysis(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const [tasks, logsRes] = await Promise.all([
        this.loadAuthorizedTasks(client, actor.organizationId),
        client.query<{ task_id: string; total_logged: string }>(
          `SELECT task_id, COALESCE(SUM(logged_minutes), 0)::text AS total_logged
           FROM work_logs
           WHERE organization_id = $1
           GROUP BY task_id`,
          [actor.organizationId],
        ),
      ]);

      const parentIds = new Set(
        tasks.map((t) => t.parent_task_id).filter((id): id is string => Boolean(id)),
      );
      const loggedMap = new Map(logsRes.rows.map((r) => [r.task_id, Number(r.total_logged)]));

      const items = tasks
        .filter((t) => !parentIds.has(t.id))
        .map((t) => {
          const estimatedMinutes = t.estimated_minutes;
          const actualMinutes = loggedMap.get(t.id) ?? 0;
          const isCompleted = t.status === 'completed';
          const varianceMinutes =
            estimatedMinutes !== null && estimatedMinutes > 0 && isCompleted
              ? actualMinutes - estimatedMinutes
              : null;
          const variancePercent =
            varianceMinutes !== null && estimatedMinutes! > 0
              ? Math.round((varianceMinutes / estimatedMinutes!) * 100)
              : null;

          return {
            taskId: t.id,
            taskCode: t.task_code,
            title: t.title,
            status: t.status,
            isCompleted,
            estimatedMinutes,
            actualMinutes,
            remainingMinutes: this.getRemainingMinutes(t),
            varianceMinutes,
            variancePercent,
          };
        });

      const completedWithEstimate = items.filter(
        (i) => i.isCompleted && i.estimatedMinutes !== null && i.estimatedMinutes > 0,
      );
      const totalEst = completedWithEstimate.reduce((s, i) => s + i.estimatedMinutes!, 0);
      const totalAct = completedWithEstimate.reduce((s, i) => s + i.actualMinutes, 0);

      return {
        completedSampleSize: completedWithEstimate.length,
        totalEstimatedMinutes: totalEst,
        totalActualMinutes: totalAct,
        aggregateVarianceMinutes: completedWithEstimate.length > 0 ? totalAct - totalEst : null,
        aggregateVariancePercent:
          totalEst > 0 ? Math.round(((totalAct - totalEst) / totalEst) * 100) : null,
        note: 'Only completed tasks with non-zero estimates are included in final variance totals.',
        items: items.slice(0, 50),
      };
    });
  }

  async previewHandover(actor: AuthenticatedActor, targetEmployeeId: string) {
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Only CTO or Managers can preview employee handovers.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const [tasks, profiles, sessionsRes] = await Promise.all([
        this.loadAuthorizedTasks(client, actor.organizationId),
        this.loadActiveProfiles(client, actor.organizationId),
        client.query<{ id: string; task_id: string; status: string }>(
          `SELECT id, task_id, status::text FROM work_sessions WHERE employee_id = $1 AND status IN ('active', 'paused')`,
          [targetEmployeeId],
        ),
      ]);

      const target = profiles.find((p) => p.id === targetEmployeeId);
      if (!target) {
        throw new NotFoundException('Employee not found.');
      }

      if (actor.role === 'manager') {
        const inScope =
          target.manager_id === actor.profileId ||
          target.team_manager_id === actor.profileId;
        if (!inScope) {
          throw new ForbiddenException('Managers can only preview handovers within their own hierarchy.');
        }
      }

      const activeAssigned = tasks.filter(
        (t) => t.assignee_id === targetEmployeeId && t.status !== 'completed',
      );
      const totalRemainingMinutes = activeAssigned.reduce(
        (s, t) => s + (this.getRemainingMinutes(t) ?? 0),
        0,
      );

      const sim = await this.simulateAssignment(actor, {
        estimatedMinutes: Math.max(60, totalRemainingMinutes),
        teamId: target.team_id ?? undefined,
      });
      const recommendedReplacements = sim.candidates
        .filter((c) => c.employeeId !== targetEmployeeId)
        .slice(0, 3);

      return {
        readOnlyPreview: true,
        employee: {
          id: target.id,
          employeeCode: target.employee_code,
          name: target.name,
          role: target.role,
          title: target.title,
        },
        activeAssignedCount: activeAssigned.length,
        pendingReviewsCount: activeAssigned.filter((t) => t.status === 'in_review').length,
        blockedTasksCount: activeAssigned.filter((t) => t.status === 'blocked').length,
        runningTimersCount: sessionsRes.rows.length,
        totalRemainingMinutes,
        tasksRequiringHandover: activeAssigned.map((t) => ({
          taskId: t.id,
          taskCode: t.task_code,
          title: t.title,
          status: t.status,
          priority: t.priority,
          dueDate: t.due_date,
          remainingMinutes: this.getRemainingMinutes(t),
        })),
        recommendedReplacements,
        handoverChecklist: [
          'Pause or stop any active work timer sessions before reassignment.',
          'Review pending rework or review items with the Team Lead.',
          'Confirm replacement owner for each active task via What-If Simulator.',
          'Preserve historical work logs and task comments (audit-safe).',
        ],
      };
    });
  }

  async getDashboardIntelligence(actor: AuthenticatedActor) {
    const [risks, actions, reviews, brief, focus] = await Promise.all([
      this.getDeliveryRisks(actor),
      this.getActions(actor),
      this.getReviewInsights(actor),
      this.getDailyBrief(actor),
      this.getFocusPlan(actor),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      role: actor.role,
      deliveryPulse: risks.summary,
      projectForecasts: risks.projectForecasts,
      topRisks: risks.forecasts
        .filter((f) => f.riskCategory !== 'On Track')
        .slice(0, 8),
      topActions: actions.actions.slice(0, 8),
      reviewInsights: {
        pendingQueueSize: reviews.pendingQueueSize,
        avgPendingWaitHours: reviews.avgPendingWaitHours,
        firstPassApprovalRatePercent: reviews.firstPassApprovalRatePercent,
        reworkTaskCount: reviews.reworkTaskCount,
        avgReviewTurnaroundHours: reviews.avgReviewTurnaroundHours,
      },
      dailyBrief: brief,
      focusPlan: focus,
    };
  }
}
