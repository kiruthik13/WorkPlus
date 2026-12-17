import { EmployeeAvailability, Role, TaskCategory, TaskPriority, TaskStatus } from '@/types/domain';

export const ROLE_LABELS: Record<Role, string> = {
  cto: 'Chief Technology Officer',
  manager: 'Engineering Manager',
  team_lead: 'Team Lead',
  member: 'Team Member',
};

export const ROLE_SHORT_LABELS: Record<Role, string> = {
  cto: 'CTO',
  manager: 'Manager',
  team_lead: 'Team Lead',
  member: 'Member',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  draft: 'Draft',
  todo: 'To Do',
  in_progress: 'In Progress',
  blocked: 'Blocked',
  in_review: 'In Review',
  rework_required: 'Rework Required',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const CATEGORY_LABELS: Record<TaskCategory, string> = {
  individual: 'Individual',
  team: 'Team',
  assigned: 'Assigned',
  delegated: 'Delegated',
  parent: 'Parent Epic',
  subtask: 'Subtask',
  recurring: 'Recurring',
};

export const AVAILABILITY_LABELS: Record<EmployeeAvailability, string> = {
  available: 'Available',
  busy: 'Focused',
  in_meeting: 'In Meeting',
  on_leave: 'On Leave',
  overallocated: 'Overallocated',
};
