export type Role = 'cto' | 'manager' | 'team_lead' | 'member';

export type TaskStatus =
  | 'draft'
  | 'todo'
  | 'in_progress'
  | 'blocked'
  | 'in_review'
  | 'rework_required'
  | 'completed'
  | 'cancelled';

export type TaskCategory =
  | 'individual'
  | 'team'
  | 'assigned'
  | 'delegated'
  | 'parent'
  | 'subtask'
  | 'recurring';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';
export type TaskVisibility = 'private' | 'team' | 'department' | 'company';

export interface AuthenticatedActor {
  profileId: string;
  authUserId: string;
  organizationId: string;
  email: string;
  name: string;
  role: Role;
  teamId: string | null;
  managedTeamIds: string[];
  managerId: string | null;
  isActive: boolean;
}

export const ROLE_RANK: Record<Role, number> = {
  cto: 4,
  manager: 3,
  team_lead: 2,
  member: 1,
};
