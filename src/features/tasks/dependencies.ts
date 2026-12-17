import { Employee, Task } from '@/types/domain';
import { differenceInCalendarDays, parseISO } from 'date-fns';

/**
 * Checks whether adding `candidateDependencyId` as a dependency of `taskId`
 * would create a self-dependency or circular dependency chain.
 */
export function wouldCreateCircularDependency(
  taskId: string,
  candidateDependencyId: string,
  allTasks: Task[],
): { hasCycle: boolean; reason?: string } {
  if (taskId === candidateDependencyId) {
    return { hasCycle: true, reason: 'A task cannot depend on itself.' };
  }

  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const visited = new Set<string>();
  const queue: string[] = [candidateDependencyId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    if (currentId === taskId) {
      return {
        hasCycle: true,
        reason: 'Adding this dependency would create a circular dependency chain.',
      };
    }
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const current = taskMap.get(currentId);
    if (current) {
      for (const depId of current.dependencyIds) {
        if (!visited.has(depId)) {
          queue.push(depId);
        }
      }
    }
  }

  return { hasCycle: false };
}

export function getDownstreamBlockedTasks(taskId: string, allTasks: Task[]): Task[] {
  return allTasks.filter((t) => !t.isArchived && t.dependencyIds.includes(taskId));
}

export type DeadlineRiskLevel = 'low' | 'medium' | 'high' | 'critical' | 'insufficient_info';

export interface DeadlineRiskAssessment {
  level: DeadlineRiskLevel;
  reasons: string[];
  suggestedActions: string[];
}

export function calculateDeadlineRisk(
  task: Task,
  assignee: Employee | undefined,
  assigneeRemainingHours: number,
  allTasks: Task[],
  referenceDate: Date = new Date(),
): DeadlineRiskAssessment {
  if (task.status === 'completed' || task.status === 'cancelled') {
    return { level: 'low', reasons: ['Task is already closed.'], suggestedActions: [] };
  }

  const reasons: string[] = [];
  const suggestedActions: string[] = [];

  // Handle missing estimates explicitly rather than inventing values
  if (task.estimatedHours === null || task.estimatedHours === undefined || task.estimatedHours <= 0) {
    reasons.push('Missing estimated effort — cannot compute reliable capacity vs. remaining work.');
    suggestedActions.push('Add an effort estimate (hours) to enable deadline risk tracking.');
    return {
      level: 'insufficient_info',
      reasons,
      suggestedActions,
    };
  }

  const daysUntilDue = differenceInCalendarDays(parseISO(task.dueDate), referenceDate);
  const remainingHours = Math.max(0, task.estimatedHours - task.actualHours);
  const unresolvedDeps = task.dependencyIds
    .map((id) => allTasks.find((t) => t.id === id))
    .filter((dep): dep is Task => Boolean(dep && dep.status !== 'completed' && dep.status !== 'cancelled'));

  let score = 0;

  if (daysUntilDue < 0) {
    score += 4;
    reasons.push(`Overdue by ${Math.abs(daysUntilDue)} day(s) with ${remainingHours}h remaining.`);
    suggestedActions.push('Escalate blockers or negotiate a revised target deadline.');
  } else if (daysUntilDue <= 2 && remainingHours > 4) {
    score += 3;
    reasons.push(`Due in ${daysUntilDue} day(s) with ${remainingHours}h of effort remaining.`);
    suggestedActions.push('Reallocate lower-priority tasks or add a collaborator.');
  } else if (daysUntilDue <= 5 && remainingHours > 12) {
    score += 2;
    reasons.push(`Tight window (${daysUntilDue}d left) for ${remainingHours}h remaining effort.`);
  }

  if (task.status === 'blocked') {
    score += 3;
    reasons.push(`Currently blocked: ${task.blockerReason ?? 'No reason specified'}`);
    suggestedActions.push('Resolve active blocker or escalate to Team Lead / Manager.');
  }

  if (unresolvedDeps.length > 0) {
    score += unresolvedDeps.length >= 2 ? 2 : 1;
    reasons.push(`${unresolvedDeps.length} upstream dependency task(s) are still incomplete.`);
    suggestedActions.push('Review upstream dependencies and unblock critical path.');
  }

  if (assignee) {
    const netCapacity = Math.max(0, assignee.weeklyCapacityHours - assignee.plannedLeaveHours);
    if (netCapacity > 0 && assigneeRemainingHours > netCapacity) {
      score += 2;
      reasons.push(
        `${assignee.name} is overallocated (${Math.round((assigneeRemainingHours / netCapacity) * 100)}% capacity utilization).`,
      );
      suggestedActions.push('Run workload simulation to evaluate reassignment options.');
    }
    if (assignee.availability === 'on_leave') {
      score += 2;
      reasons.push(`${assignee.name} is currently on leave.`);
      suggestedActions.push('Reassign task or adjust due date for leave coverage.');
    }
  }

  if (reasons.length === 0) {
    reasons.push('Sufficient capacity and clear dependency path before due date.');
  }

  const level: DeadlineRiskLevel =
    score >= 5 ? 'critical' : score >= 3 ? 'high' : score >= 1 ? 'medium' : 'low';

  return { level, reasons, suggestedActions };
}
