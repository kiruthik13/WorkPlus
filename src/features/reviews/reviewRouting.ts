import { canReviewTask } from '@/permissions/rbac';
import { Employee, Task, Team } from '@/types/domain';

export interface ReviewerResolutionResult {
  reviewer: Employee | null;
  reason?: string;
}

/**
 * Centralized reviewer resolution service.
 * Resolves an authorized reviewer based on task ownership, owning team,
 * reporting hierarchy, availability, and self-approval restrictions.
 * Never hardcodes employee IDs.
 */
export function resolveAuthorizedReviewer(
  task: Task,
  allEmployees: Employee[],
  teams: Team[],
): ReviewerResolutionResult {
  const empMap = new Map(allEmployees.map((e) => [e.id, e]));
  const team = task.owningTeamId ? teams.find((t) => t.id === task.owningTeamId) : undefined;

  const candidateIds: string[] = [];

  // 1. Owning team's Team Lead, then Manager
  if (team) {
    if (team.leadId) candidateIds.push(team.leadId);
    if (team.managerId) candidateIds.push(team.managerId);
  }

  // 2. Walk up the assignee's direct reporting chain
  let cursor = empMap.get(task.assigneeId);
  const seen = new Set<string>();
  while (cursor?.managerId && !seen.has(cursor.managerId)) {
    seen.add(cursor.managerId);
    candidateIds.push(cursor.managerId);
    cursor = empMap.get(cursor.managerId);
  }

  // 3. Any active CTO as final escalation authority (never hardcoded ID)
  for (const emp of allEmployees) {
    if (emp.role === 'cto' && emp.isActive) {
      candidateIds.push(emp.id);
    }
  }

  // Deduplicate while preserving priority order
  const orderedUnique = Array.from(new Set(candidateIds))
    .map((id) => empMap.get(id))
    .filter((e): e is Employee => Boolean(e && e.isActive));

  const authorized = orderedUnique.filter((candidate) =>
    canReviewTask(candidate, task, allEmployees, teams),
  );

  if (authorized.length === 0) {
    return {
      reviewer: null,
      reason: 'No authorized active reviewer is available for this task.',
    };
  }

  // Prefer reviewers who are not on leave
  const availableReviewer = authorized.find((r) => r.availability !== 'on_leave');
  return {
    reviewer: availableReviewer ?? authorized[0],
  };
}
