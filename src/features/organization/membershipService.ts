import { canManageTeam } from '@/permissions/rbac';
import { Employee, Task, Team } from '@/types/domain';
import { validateReportingHierarchy } from './hierarchyValidation';

const ACTIVE_TASK_STATUSES = new Set([
  'todo',
  'in_progress',
  'blocked',
  'in_review',
  'rework_required',
]);

export interface UnresolvedResponsibilities {
  activeTeamTasks: Task[];
  pendingReviewTasks: Task[];
  hasRunningTimer: boolean;
  totalBlockingCount: number;
}

export function getEmployeeUnresolvedResponsibilities(
  employeeId: string,
  sourceTeamId: string | null,
  tasks: Task[],
  activeTimerTaskId: string | null,
  activeTimerRunning: boolean,
): UnresolvedResponsibilities {
  const activeTeamTasks = tasks.filter(
    (t) =>
      !t.isArchived &&
      t.assigneeId === employeeId &&
      ACTIVE_TASK_STATUSES.has(t.status) &&
      (sourceTeamId === null || t.owningTeamId === sourceTeamId),
  );
  const pendingReviewTasks = activeTeamTasks.filter((t) => t.status === 'in_review');
  const hasRunningTimer =
    activeTimerRunning &&
    activeTimerTaskId !== null &&
    activeTeamTasks.some((t) => t.id === activeTimerTaskId);

  return {
    activeTeamTasks,
    pendingReviewTasks,
    hasRunningTimer,
    totalBlockingCount: activeTeamTasks.length,
  };
}

export interface MembershipMutationResult {
  ok: boolean;
  error?: string;
  teams?: Team[];
  employees?: Employee[];
  createdTeam?: Team;
  addedIds?: string[];
}

function validateAndAuthorizeEmployeeMove(params: {
  actor: Employee;
  emp: Employee | undefined;
  targetTeamId: string | null;
  teams: Team[];
  tasks: Task[];
  activeTimerTaskId: string | null;
  activeTimerRunning: boolean;
  allowHandoverOverride?: boolean;
}): string | null {
  const {
    actor,
    emp,
    targetTeamId,
    teams,
    tasks,
    activeTimerTaskId,
    activeTimerRunning,
    allowHandoverOverride = false,
  } = params;

  if (!emp || !emp.isActive) {
    return 'Selected employee is inactive or does not exist.';
  }
  if (emp.role === 'cto' || emp.role === 'manager') {
    return `${emp.name} (${emp.role}) cannot be assigned as an ordinary team member.`;
  }
  if (emp.role === 'team_lead') {
    return `${emp.name} is a Team Lead and cannot be moved through ordinary member operations.`;
  }

  const sourceTeam = emp.teamId ? teams.find((t) => t.id === emp.teamId) : undefined;
  if (sourceTeam && sourceTeam.id !== targetTeamId) {
    if (actor.role !== 'cto' && !canManageTeam(actor, sourceTeam)) {
      return `Unauthorized: ${emp.name} belongs to ${sourceTeam.name}, which is outside your management scope.`;
    }

    if (!allowHandoverOverride) {
      const unresolved = getEmployeeUnresolvedResponsibilities(
        emp.id,
        sourceTeam.id,
        tasks,
        activeTimerTaskId,
        activeTimerRunning,
      );
      if (unresolved.totalBlockingCount > 0) {
        return `${emp.name} has ${unresolved.totalBlockingCount} active task(s) in ${sourceTeam.name}. Reassign or confirm handover before moving.`;
      }
    }
  }

  return null;
}

export function executeCreateTeam(params: {
  actor: Employee;
  input: {
    name: string;
    code: string;
    description: string;
    department: string;
    managerId: string;
    leadId: string;
    memberIds?: string[];
    color: string;
  };
  employees: Employee[];
  teams: Team[];
  tasks: Task[];
  activeTimerTaskId: string | null;
  activeTimerRunning: boolean;
  allowHandoverOverride?: boolean;
}): MembershipMutationResult {
  const { actor, input, employees, teams, tasks, activeTimerTaskId, activeTimerRunning, allowHandoverOverride } = params;

  if (actor.role !== 'cto' && actor.role !== 'manager') {
    return { ok: false, error: 'Only CTO or Managers can create new teams.' };
  }

  const trimmedName = input.name.trim();
  const trimmedCode = input.code.trim().toUpperCase();
  if (!trimmedName || !trimmedCode) {
    return { ok: false, error: 'Team name and code are required.' };
  }

  if (teams.some((t) => t.name.toLowerCase() === trimmedName.toLowerCase() || t.code.toUpperCase() === trimmedCode)) {
    return { ok: false, error: `A team with name "${trimmedName}" or code "${trimmedCode}" already exists.` };
  }

  const manager = employees.find((e) => e.id === input.managerId && e.isActive);
  if (!manager || (manager.role !== 'manager' && manager.role !== 'cto')) {
    return { ok: false, error: 'Selected team manager is invalid or inactive.' };
  }
  if (actor.role === 'manager' && manager.id !== actor.id) {
    return { ok: false, error: 'Managers can only create teams under their own management.' };
  }

  const lead = employees.find((e) => e.id === input.leadId && e.isActive);
  if (!lead || lead.role !== 'team_lead') {
    return { ok: false, error: 'Selected Team Lead must be an active Team Lead.' };
  }
  if (actor.role === 'manager' && lead.managerId !== actor.id && !actor.managedTeamIds.includes(lead.teamId ?? '')) {
    return { ok: false, error: `Selected Team Lead ${lead.name} is outside your reporting hierarchy.` };
  }

  const requestedMembers = input.memberIds ?? [];
  if (new Set(requestedMembers).size !== requestedMembers.length) {
    return { ok: false, error: 'Duplicate employee IDs are not permitted.' };
  }

  for (const memberId of requestedMembers) {
    if (memberId === lead.id || memberId === manager.id) {
      return { ok: false, error: 'Team Lead or Manager cannot also be listed as an ordinary member.' };
    }
    const emp = employees.find((e) => e.id === memberId);
    const err = validateAndAuthorizeEmployeeMove({
      actor,
      emp,
      targetTeamId: null,
      teams,
      tasks,
      activeTimerTaskId,
      activeTimerRunning,
      allowHandoverOverride,
    });
    if (err) return { ok: false, error: err };
  }

  const newTeam: Team = {
    id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: trimmedName,
    code: trimmedCode,
    description: input.description.trim() || 'Enterprise engineering team.',
    department: input.department.trim() || 'Engineering',
    managerId: manager.id,
    leadId: lead.id,
    memberIds: [...requestedMembers],
    color: input.color,
  };

  const movedSet = new Set(requestedMembers);
  const nextTeams = [
    ...teams.map((t) => ({
      ...t,
      memberIds: t.memberIds.filter((id) => !movedSet.has(id)),
    })),
    newTeam,
  ];

  const nextEmployees = employees.map((e) => {
    if (e.id === manager.id) {
      return { ...e, managedTeamIds: Array.from(new Set([...e.managedTeamIds, newTeam.id])) };
    }
    if (e.id === lead.id) {
      return {
        ...e,
        teamId: newTeam.id,
        managerId: manager.id,
        managedTeamIds: Array.from(new Set([...e.managedTeamIds, newTeam.id])),
      };
    }
    if (movedSet.has(e.id)) {
      return { ...e, teamId: newTeam.id, managerId: lead.id };
    }
    return e;
  });

  const hierarchyCheck = validateReportingHierarchy(nextEmployees);
  if (!hierarchyCheck.valid) {
    return { ok: false, error: hierarchyCheck.errors[0] };
  }

  return { ok: true, teams: nextTeams, employees: nextEmployees, createdTeam: newTeam, addedIds: requestedMembers };
}

export function executeAddMembersToTeam(params: {
  actor: Employee;
  teamId: string;
  employeeIds: string[];
  employees: Employee[];
  teams: Team[];
  tasks: Task[];
  activeTimerTaskId: string | null;
  activeTimerRunning: boolean;
  allowHandoverOverride?: boolean;
}): MembershipMutationResult {
  const { actor, teamId, employeeIds, employees, teams, tasks, activeTimerTaskId, activeTimerRunning, allowHandoverOverride } = params;

  const targetTeam = teams.find((t) => t.id === teamId);
  if (!targetTeam) return { ok: false, error: 'Team not found.' };
  if (actor.role !== 'cto' && !canManageTeam(actor, targetTeam)) {
    return { ok: false, error: 'You are not authorized to add members to this team.' };
  }
  if (employeeIds.length === 0) {
    return { ok: false, error: 'Select at least one eligible employee to add.' };
  }
  if (new Set(employeeIds).size !== employeeIds.length) {
    return { ok: false, error: 'Duplicate employee IDs are not permitted.' };
  }

  for (const empId of employeeIds) {
    if (targetTeam.memberIds.includes(empId)) {
      const existing = employees.find((e) => e.id === empId);
      return { ok: false, error: `${existing?.name ?? empId} is already a member of ${targetTeam.name}.` };
    }
    const emp = employees.find((e) => e.id === empId);
    const err = validateAndAuthorizeEmployeeMove({
      actor,
      emp,
      targetTeamId: teamId,
      teams,
      tasks,
      activeTimerTaskId,
      activeTimerRunning,
      allowHandoverOverride,
    });
    if (err) return { ok: false, error: err };
  }

  const addSet = new Set(employeeIds);
  const nextTeams = teams.map((t) => {
    if (t.id === teamId) {
      return { ...t, memberIds: [...t.memberIds, ...employeeIds] };
    }
    return { ...t, memberIds: t.memberIds.filter((id) => !addSet.has(id)) };
  });

  const nextEmployees = employees.map((e) =>
    addSet.has(e.id) ? { ...e, teamId, managerId: targetTeam.leadId } : e,
  );

  const hierarchyCheck = validateReportingHierarchy(nextEmployees);
  if (!hierarchyCheck.valid) {
    return { ok: false, error: hierarchyCheck.errors[0] };
  }

  return { ok: true, teams: nextTeams, employees: nextEmployees, addedIds: employeeIds };
}

export function executeRemoveMemberFromTeam(params: {
  actor: Employee;
  teamId: string;
  employeeId: string;
  employees: Employee[];
  teams: Team[];
  tasks: Task[];
  activeTimerTaskId: string | null;
  activeTimerRunning: boolean;
  allowHandoverOverride?: boolean;
}): MembershipMutationResult {
  const { actor, teamId, employeeId, employees, teams, tasks, activeTimerTaskId, activeTimerRunning, allowHandoverOverride } = params;

  const targetTeam = teams.find((t) => t.id === teamId);
  const emp = employees.find((e) => e.id === employeeId);
  if (!targetTeam || !emp) return { ok: false, error: 'Team or employee not found.' };

  if (actor.role !== 'cto' && !canManageTeam(actor, targetTeam)) {
    return { ok: false, error: 'You are not authorized to remove members from this team.' };
  }
  if (emp.role === 'team_lead' || employeeId === targetTeam.leadId) {
    return { ok: false, error: 'Team Leads cannot be removed through ordinary member operations.' };
  }
  if (!targetTeam.memberIds.includes(employeeId) && emp.teamId !== teamId) {
    return { ok: false, error: `${emp.name} is not a member of ${targetTeam.name}.` };
  }

  if (!allowHandoverOverride) {
    const unresolved = getEmployeeUnresolvedResponsibilities(
      emp.id,
      teamId,
      tasks,
      activeTimerTaskId,
      activeTimerRunning,
    );
    if (unresolved.totalBlockingCount > 0) {
      return {
        ok: false,
        error: `${emp.name} has ${unresolved.totalBlockingCount} active task(s) in ${targetTeam.name}. Reassign or confirm handover first.`,
      };
    }
  }

  const nextTeams = teams.map((t) =>
    t.id === teamId ? { ...t, memberIds: t.memberIds.filter((id) => id !== employeeId) } : t,
  );
  const nextEmployees = employees.map((e) =>
    e.id === employeeId ? { ...e, teamId: null, managerId: targetTeam.managerId } : e,
  );

  const hierarchyCheck = validateReportingHierarchy(nextEmployees);
  if (!hierarchyCheck.valid) {
    return { ok: false, error: hierarchyCheck.errors[0] };
  }

  return { ok: true, teams: nextTeams, employees: nextEmployees };
}

export function executeTransferEmployeeTeam(params: {
  actor: Employee;
  employeeId: string;
  newTeamId: string;
  employees: Employee[];
  teams: Team[];
  tasks: Task[];
  activeTimerTaskId: string | null;
  activeTimerRunning: boolean;
  allowHandoverOverride?: boolean;
}): MembershipMutationResult {
  const { actor, employeeId, newTeamId, employees, teams, tasks, activeTimerTaskId, activeTimerRunning, allowHandoverOverride } = params;

  const targetTeam = teams.find((t) => t.id === newTeamId);
  const emp = employees.find((e) => e.id === employeeId);
  if (!targetTeam || !emp) return { ok: false, error: 'Employee or target team not found.' };
  if (emp.teamId === newTeamId) {
    return { ok: false, error: `${emp.name} is already a member of ${targetTeam.name}.` };
  }
  if (actor.role !== 'cto' && !canManageTeam(actor, targetTeam)) {
    return { ok: false, error: `You are not authorized to transfer employees into ${targetTeam.name}.` };
  }

  const err = validateAndAuthorizeEmployeeMove({
    actor,
    emp,
    targetTeamId: newTeamId,
    teams,
    tasks,
    activeTimerTaskId,
    activeTimerRunning,
    allowHandoverOverride,
  });
  if (err) return { ok: false, error: err };

  const nextTeams = teams.map((t) => {
    const filtered = t.memberIds.filter((id) => id !== employeeId);
    if (t.id === newTeamId) {
      return { ...t, memberIds: [...filtered, employeeId] };
    }
    return { ...t, memberIds: filtered };
  });

  const nextEmployees = employees.map((e) =>
    e.id === employeeId ? { ...e, teamId: newTeamId, managerId: targetTeam.leadId } : e,
  );

  const hierarchyCheck = validateReportingHierarchy(nextEmployees);
  if (!hierarchyCheck.valid) {
    return { ok: false, error: hierarchyCheck.errors[0] };
  }

  return { ok: true, teams: nextTeams, employees: nextEmployees };
}
