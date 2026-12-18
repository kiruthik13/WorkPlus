import { Employee, Project, Task, Team } from '@/types/domain';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { format, startOfWeek, startOfMonth, subDays, subWeeks, subMonths, differenceInHours, isBefore, isToday, parseISO, startOfDay } from 'date-fns';

/**
 * Returns leaf/countable tasks so parent tasks and their subtasks are never double-counted
 * in effort or completion totals.
 */
export function getCountableTasks(tasks: Task[]): Task[] {
  const active = tasks.filter((t) => !t.isArchived && t.status !== 'cancelled');
  const parentIds = new Set(
    active.filter((t) => t.parentTaskId !== null).map((t) => t.parentTaskId!),
  );
  return active.filter((t) => !parentIds.has(t.id));
}

export function isTaskOverdue(task: Task, refDate: Date = new Date()): boolean {
  if (task.status === 'completed' || task.status === 'cancelled' || task.isArchived) return false;
  return isBefore(parseISO(task.dueDate), startOfDay(refDate));
}

export function isTaskDueToday(task: Task): boolean {
  if (task.status === 'completed' || task.status === 'cancelled' || task.isArchived) return false;
  return isToday(parseISO(task.dueDate));
}

export interface AnalyticsSnapshot {
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  onTimeCompletedCount: number;
  inProgressTasks: number;
  overdueTasks: number;
  blockedTasks: number;
  attentionTasksCount: number;
  inReviewTasks: number;
  onTimeCompletionRate: number;
  overdueRate: number;
  estimatedHoursTotal: number;
  actualHoursTotal: number;
  firstPassApprovalRate: number;
  avgReviewTurnaroundHours: number;
  avgTeamUtilizationPct: number;
}

export function completionTrend(tasks: Task[], period: 'daily' | 'weekly' | 'monthly', now = new Date()) {
  const daily = period === 'daily';
  const weekly = period === 'weekly';
  const bucket = (date: Date) => daily ? startOfDay(date)
    : weekly ? startOfWeek(date, { weekStartsOn: 1 }) : startOfMonth(date);
  const subtract = daily ? subDays : weekly ? subWeeks : subMonths;
  const count = daily ? 7 : 6;
  const dates = Array.from({ length: count }, (_, i) => bucket(subtract(now, count - i - 1)));
  const data = dates.map(() => 0);
  for (const task of getCountableTasks(tasks)) {
    if (task.status !== 'completed' || !task.completedAt) continue;
    const date = parseISO(task.completedAt);
    if (date > now || date < dates[0]) continue;
    const key = bucket(date).getTime();
    const index = dates.findIndex((d) => d.getTime() === key);
    if (index >= 0) data[index]++;
  }
  return { data, labels: dates.map((d) => format(d, daily ? 'EEE' : weekly ? 'MMM d' : 'MMM')) };
}

export function computeAnalyticsSnapshot(
  tasks: Task[],
  employees: Employee[],
  refDate: Date = new Date(),
): AnalyticsSnapshot {
  const countable = getCountableTasks(tasks);
  const totalTasks = countable.length;
  const completed = countable.filter((t) => t.status === 'completed');
  const inProgressTasks = countable.filter((t) => t.status === 'in_progress').length;
  const overdueTasks = countable.filter((t) => isTaskOverdue(t, refDate)).length;
  const blockedTasks = countable.filter((t) => t.status === 'blocked').length;
  const attentionTasksCount = countable.filter((t) => t.status === 'blocked' || isTaskOverdue(t, refDate)).length;
  const inReviewTasks = countable.filter((t) => t.status === 'in_review').length;

  const onTimeCompleted = completed.filter((t) => {
    if (!t.completedAt) return true;
    return !isBefore(parseISO(t.originalDueDate), startOfDay(parseISO(t.completedAt)));
  }).length;

  const completionRate = totalTasks > 0 ? Math.round((completed.length / totalTasks) * 1000) / 10 : 0;
  const onTimeCompletionRate = completed.length > 0 ? Math.round((onTimeCompleted / completed.length) * 100) : 0;
  const overdueRate = totalTasks > 0 ? Math.round((overdueTasks / totalTasks) * 100) : 0;

  let estimatedHoursTotal = 0;
  let actualHoursTotal = 0;
  for (const t of countable) {
    estimatedHoursTotal += t.estimatedHours ?? 0;
    actualHoursTotal += t.actualHours;
  }

  // First-pass approval rate & review turnaround
  const reviewedTasks = countable.filter((t) => t.reviewHistory.length > 0);
  const firstPassApproved = reviewedTasks.filter(
    (t) => t.reviewHistory[0]?.decision === 'approved',
  ).length;
  const firstPassApprovalRate =
    reviewedTasks.length > 0 ? Math.round((firstPassApproved / reviewedTasks.length) * 100) : 100;

  let totalTurnaroundHours = 0;
  let reviewCount = 0;
  for (const t of countable) {
    for (const rev of t.reviewHistory) {
      totalTurnaroundHours += Math.max(1, differenceInHours(parseISO(rev.reviewedAt), parseISO(rev.submittedAt)));
      reviewCount++;
    }
  }
  const avgReviewTurnaroundHours = reviewCount > 0 ? Math.round(totalTurnaroundHours / reviewCount) : 0;

  const activeEmployees = employees.filter((e) => e.isActive);
  const avgTeamUtilizationPct =
    activeEmployees.length > 0
      ? Math.round(
          activeEmployees.reduce((acc, emp) => acc + calculateEmployeeWorkload(emp, tasks).utilizationPct, 0) /
            activeEmployees.length,
        )
      : 0;

  return {
    totalTasks,
    completedTasks: completed.length,
    completionRate,
    onTimeCompletedCount: onTimeCompleted,
    inProgressTasks,
    overdueTasks,
    blockedTasks,
    attentionTasksCount,
    inReviewTasks,
    onTimeCompletionRate,
    overdueRate,
    estimatedHoursTotal,
    actualHoursTotal,
    firstPassApprovalRate,
    avgReviewTurnaroundHours,
    avgTeamUtilizationPct,
  };
}

export interface ProjectHealthSummary {
  project: Project;
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  blockedTasks: number;
  completionPct: number;
  healthLabel: 'Healthy' | 'At Risk' | 'Critical';
}

export function computeProjectHealth(projects: Project[], tasks: Task[]): ProjectHealthSummary[] {
  const countable = getCountableTasks(tasks);
  return projects.map((project) => {
    const pTasks = countable.filter((t) => t.projectId === project.id);
    const completedTasks = pTasks.filter((t) => t.status === 'completed').length;
    const overdueTasks = pTasks.filter((t) => isTaskOverdue(t)).length;
    const blockedTasks = pTasks.filter((t) => t.status === 'blocked').length;
    const completionPct = pTasks.length > 0 ? Math.round((completedTasks / pTasks.length) * 100) : 0;

    const healthLabel: ProjectHealthSummary['healthLabel'] =
      blockedTasks >= 2 || overdueTasks >= 3 || project.status === 'at_risk'
        ? overdueTasks >= 4
          ? 'Critical'
          : 'At Risk'
        : 'Healthy';

    return {
      project,
      totalTasks: pTasks.length,
      completedTasks,
      overdueTasks,
      blockedTasks,
      completionPct,
      healthLabel,
    };
  });
}

export interface TeamWorkloadOverview {
  team: Team;
  memberCount: number;
  avgUtilizationPct: number;
  overallocatedCount: number;
  activeTasksCount: number;
  blockedCount: number;
}

export function computeTeamWorkloads(teams: Team[], employees: Employee[], tasks: Task[]): TeamWorkloadOverview[] {
  const countable = getCountableTasks(tasks);
  return teams.map((team) => {
    const teamMembers = employees.filter((e) => e.teamId === team.id && e.isActive);
    const workloads = teamMembers.map((m) => calculateEmployeeWorkload(m, tasks));
    const avgUtilizationPct =
      workloads.length > 0
        ? Math.round(workloads.reduce((sum, w) => sum + w.utilizationPct, 0) / workloads.length)
        : 0;
    const overallocatedCount = workloads.filter((w) => w.isOverallocated).length;
    const teamTasks = countable.filter((t) => t.owningTeamId === team.id);
    const activeTasksCount = teamTasks.filter((t) => t.status !== 'completed').length;
    const blockedCount = teamTasks.filter((t) => t.status === 'blocked').length;

    return {
      team,
      memberCount: teamMembers.length,
      avgUtilizationPct,
      overallocatedCount,
      activeTasksCount,
      blockedCount,
    };
  });
}

export function generateWeeklySummaryText(employee: Employee, tasks: Task[]): {
  summaryText: string;
  completedTaskIds: string[];
  hoursLogged: number;
} {
  const myTasks = tasks.filter((t) => !t.isArchived && t.assigneeId === employee.id);
  const completed = myTasks.filter((t) => t.status === 'completed');
  const inProgress = myTasks.filter((t) => t.status === 'in_progress' || t.status === 'in_review');
  const blocked = myTasks.filter((t) => t.status === 'blocked');

  const hoursLogged = myTasks.reduce((sum, t) => {
    const myLogs = t.workLogs.filter((wl) => wl.employeeId === employee.id);
    return sum + (myLogs.length > 0 ? myLogs.reduce((s, l) => s + l.hours, 0) : t.actualHours);
  }, 0);

  const lines: string[] = [
    `Weekly Work Summary — ${employee.name} (${employee.title})`,
    `Total Effort Logged: ${hoursLogged.toFixed(1)}h`,
    '',
    `Completed Deliverables (${completed.length}):`,
    ...(completed.length > 0
      ? completed.slice(0, 6).map((t) => `• [${t.code}] ${t.title}`)
      : ['• No tasks closed yet this cycle']),
    '',
    `Active & In-Review Work (${inProgress.length}):`,
    ...(inProgress.length > 0
      ? inProgress.slice(0, 5).map((t) => `• [${t.code}] ${t.title} (${t.progress}%)`)
      : ['• No active tasks']),
  ];

  if (blocked.length > 0) {
    lines.push('', `Blockers & Risks (${blocked.length}):`);
    blocked.forEach((t) => lines.push(`• [${t.code}] ${t.title}: ${t.blockerReason ?? 'Pending dependency'}`));
  }

  return {
    summaryText: lines.join('\n'),
    completedTaskIds: completed.map((t) => t.id),
    hoursLogged,
  };
}

export function buildTasksCsv(tasks: Task[], employees: Employee[], projects: Project[]): string {
  const empMap = new Map(employees.map((e) => [e.id, e.name]));
  const projMap = new Map(projects.map((p) => [p.id, p.name]));
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const header = ['Code', 'Title', 'Project', 'Status', 'Priority', 'Assignee', 'DueDate', 'EstHours', 'ActualHours', 'Progress%'].join(',');
  const rows = tasks.map((t) =>
    [
      escape(t.code),
      escape(t.title),
      escape(projMap.get(t.projectId) ?? t.projectId),
      escape(t.status),
      escape(t.priority),
      escape(empMap.get(t.assigneeId) ?? t.assigneeId),
      escape(t.dueDate),
      t.estimatedHours ?? '',
      t.actualHours,
      t.progress,
    ].join(','),
  );
  return [header, ...rows].join('\n');
}
