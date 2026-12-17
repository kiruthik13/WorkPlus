import { Employee, Task, Team } from '@/types/domain';

/**
 * Centralized Role-Based Access Control (RBAC) & Hierarchy Permission Evaluator.
 * NOTE: This is a frontend prototype simulation of authorization rules.
 * Production security must enforce these same policies on the NestJS backend.
 */

export function isEmployeeInManagerScope(
  manager: Employee,
  target: Employee,
  teams: Team[],
): boolean {
  if (target.id === manager.id) return true;
  if (target.managerId === manager.id) return true;
  if (target.teamId && manager.managedTeamIds.includes(target.teamId)) return true;
  const managedLeadIds = teams
    .filter((t) => manager.managedTeamIds.includes(t.id))
    .map((t) => t.leadId);
  if (managedLeadIds.includes(target.id)) return true;
  return false;
}

export function isTaskInManagerScope(manager: Employee, task: Task, allEmployees: Employee[], teams: Team[]): boolean {
  if (task.assigneeId === manager.id || task.ownerId === manager.id || task.creatorId === manager.id) {
    return true;
  }
  if (task.owningTeamId && manager.managedTeamIds.includes(task.owningTeamId)) {
    return true;
  }
  const assignee = allEmployees.find((e) => e.id === task.assigneeId);
  if (assignee && isEmployeeInManagerScope(manager, assignee, teams)) {
    return true;
  }
  return false;
}

export function canViewTeam(actor: Employee, team: Team): boolean {
  if (actor.role === 'cto' || actor.role === 'manager') {
    return true; // CTO and Managers have company-wide read visibility
  }
  return actor.teamId === team.id || team.leadId === actor.id;
}

export function canManageTeam(actor: Employee, team: Team): boolean {
  if (actor.role === 'cto') return true;
  if (actor.role === 'manager') {
    return team.managerId === actor.id || actor.managedTeamIds.includes(team.id);
  }
  if (actor.role === 'team_lead') {
    return team.leadId === actor.id || actor.teamId === team.id;
  }
  return false;
}

export function canViewEmployee(
  actor: Employee,
  target: Employee,
  _allEmployees: Employee[],
  _teams: Team[],
): boolean {
  if (actor.id === target.id) return true;
  if (actor.role === 'cto' || actor.role === 'manager') {
    return true; // Company-wide read-only directory for CTO & Managers
  }
  // Team Lead & Team Member can only view employees in their own team (and their direct manager/CTO if needed for reporting line)
  if (actor.teamId && target.teamId === actor.teamId) {
    return true;
  }
  if (target.managerId === actor.id || actor.managerId === target.id) {
    return true;
  }
  return false;
}

export function canViewTask(
  actor: Employee,
  task: Task,
  _allEmployees: Employee[],
  _teams: Team[],
): boolean {
  const isParticipant =
    task.assigneeId === actor.id ||
    task.ownerId === actor.id ||
    task.creatorId === actor.id ||
    task.collaboratorIds.includes(actor.id);

  if (isParticipant) return true;

  // Private tasks are strictly restricted to participants
  if (task.visibility === 'private') {
    return false;
  }

  if (actor.role === 'cto' || actor.role === 'manager') {
    return true; // Company-wide read-only visibility for CTO & Managers
  }

  // Team Lead & Member: strictly isolated to their own team
  if (actor.teamId && task.owningTeamId === actor.teamId) {
    if (actor.role === 'team_lead') return true;
    // Member can see team-shared / department / company tasks belonging to their team
    return task.visibility === 'team' || task.visibility === 'department' || task.visibility === 'company';
  }

  return false;
}

export function canEditTask(
  actor: Employee,
  task: Task,
  allEmployees: Employee[],
  teams: Team[],
): boolean {
  if (actor.role === 'cto') return true;

  if (actor.role === 'manager') {
    return isTaskInManagerScope(actor, task, allEmployees, teams);
  }

  if (actor.role === 'team_lead') {
    if (task.assigneeId === actor.id || task.ownerId === actor.id || task.creatorId === actor.id) {
      return true;
    }
    return Boolean(actor.teamId && task.owningTeamId === actor.teamId);
  }

  // Member can edit their own individual tasks or update progress on assigned tasks
  return task.assigneeId === actor.id || task.ownerId === actor.id || task.creatorId === actor.id;
}

export function canAssignToEmployee(
  actor: Employee,
  target: Employee,
  teams: Team[],
): boolean {
  if (actor.id === target.id) return true; // Any role can create/assign an individual task to themselves
  if (actor.role === 'cto') return true;
  if (actor.role === 'manager') {
    return isEmployeeInManagerScope(actor, target, teams);
  }
  if (actor.role === 'team_lead') {
    return Boolean(actor.teamId && target.teamId === actor.teamId);
  }
  // Members cannot assign tasks to other employees
  return false;
}

export function canReviewTask(
  actor: Employee,
  task: Task,
  allEmployees: Employee[],
  teams: Team[],
): boolean {
  // Nobody can approve their own review-required work
  if (actor.id === task.assigneeId || actor.id === task.ownerId) {
    return false;
  }
  if (actor.role === 'member') return false;

  const assignee = allEmployees.find((e) => e.id === task.assigneeId);
  // A subordinate cannot review a superior's deliverable
  if (assignee) {
    if (assignee.role === 'cto' && actor.role !== 'cto') return false;
    if (assignee.role === 'manager' && actor.role === 'team_lead') return false;
  }

  if (actor.role === 'cto') return true;
  if (actor.role === 'manager') {
    return isTaskInManagerScope(actor, task, allEmployees, teams);
  }
  if (actor.role === 'team_lead') {
    return Boolean(actor.teamId && task.owningTeamId === actor.teamId);
  }
  return false;
}

export function canApproveStrategic(actor: Employee): boolean {
  return actor.role === 'cto';
}

export function getVisibleTeams(actor: Employee, teams: Team[]): Team[] {
  return teams.filter((team) => canViewTeam(actor, team));
}

export function getVisibleEmployees(
  actor: Employee,
  allEmployees: Employee[],
  teams: Team[],
): Employee[] {
  return allEmployees.filter((emp) => canViewEmployee(actor, emp, allEmployees, teams));
}

export function getVisibleTasks(
  actor: Employee,
  tasks: Task[],
  allEmployees: Employee[],
  teams: Team[],
): Task[] {
  return tasks.filter((task) => canViewTask(actor, task, allEmployees, teams));
}

export function getAuthorizedAssignees(
  actor: Employee,
  allEmployees: Employee[],
  teams: Team[],
): Employee[] {
  return allEmployees.filter((emp) => emp.isActive && canAssignToEmployee(actor, emp, teams));
}

export interface DependencyDisplayInfo {
  id: string;
  code: string;
  visible: boolean;
  title: string;
  status: Task['status'];
  assigneeName?: string;
}

export function getDependencyDisplayInfo(
  actor: Employee,
  depTask: Task,
  allEmployees: Employee[],
  teams: Team[],
): DependencyDisplayInfo {
  const allowed = canViewTask(actor, depTask, allEmployees, teams);
  if (!allowed) {
    return {
      id: depTask.id,
      code: depTask.code,
      visible: false,
      title: 'External Team Dependency',
      status: depTask.status,
    };
  }
  const assignee = allEmployees.find((e) => e.id === depTask.assigneeId);
  return {
    id: depTask.id,
    code: depTask.code,
    visible: true,
    title: depTask.title,
    status: depTask.status,
    assigneeName: assignee?.name,
  };
}
