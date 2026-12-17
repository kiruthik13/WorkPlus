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

export type EmployeeAvailability = 'available' | 'busy' | 'in_meeting' | 'on_leave' | 'overallocated';

export type ProjectStatus = 'active' | 'at_risk' | 'on_hold' | 'completed';

export type NotificationCategory =
  | 'assignment'
  | 'reassignment'
  | 'deadline'
  | 'overdue'
  | 'review_request'
  | 'approval'
  | 'rework'
  | 'blocker'
  | 'workload'
  | 'project_risk'
  | 'mention';

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  emailChangeCount?: number;
  role: Role;
  title: string;
  avatarColor: string;
  teamId: string | null;
  managedTeamIds: string[];
  managerId: string | null;
  skills: string[];
  weeklyCapacityHours: number;
  plannedLeaveHours: number;
  availability: EmployeeAvailability;
  experienceYears: number;
  joinedAt: string;
  isActive: boolean;
}

export interface Team {
  id: string;
  name: string;
  code: string;
  description: string;
  department: string;
  managerId: string;
  leadId: string;
  memberIds: string[];
  color: string;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string;
  completed: boolean;
  ownerId: string;
}

export interface Project {
  id: string;
  name: string;
  code: string;
  description: string;
  status: ProjectStatus;
  ownerId: string;
  teamIds: string[];
  memberIds?: string[];
  startDate: string;
  targetEndDate: string;
  milestones: ProjectMilestone[];
}

export interface TaskChecklistItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskAttachment {
  id: string;
  name: string;
  sizeLabel: string;
  type: 'document' | 'image' | 'archive' | 'link';
  description?: string;
  previewUri?: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface WorkLog {
  id: string;
  employeeId: string;
  hours: number;
  note: string;
  loggedAt: string;
}

export interface TaskComment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  mentions: string[];
}

export interface ReviewRecord {
  id: string;
  reviewerId: string;
  decision: 'approved' | 'rework_required';
  feedback: string;
  reviewedAt: string;
  submittedAt: string;
}

export interface TaskActivity {
  id: string;
  actorId: string;
  action: string;
  fromStatus?: TaskStatus;
  toStatus?: TaskStatus;
  detail?: string;
  timestamp: string;
}

export interface Task {
  id: string;
  code: string;
  title: string;
  description: string;
  projectId: string;
  category: TaskCategory;
  owningTeamId: string | null;
  ownerId: string; // Accountable owner
  assigneeId: string;
  creatorId: string;
  collaboratorIds: string[];
  parentTaskId: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  startDate: string;
  dueDate: string;
  originalDueDate: string;
  estimatedHours: number | null;
  actualHours: number;
  progress: number; // 0-100
  acceptanceCriteria: string[];
  checklist: TaskChecklistItem[];
  tags: string[];
  dependencyIds: string[];
  requiresReview: boolean;
  visibility: TaskVisibility;
  attachments: TaskAttachment[];
  workLogs: WorkLog[];
  comments: TaskComment[];
  reviewHistory: ReviewRecord[];
  activityHistory: TaskActivity[];
  blockerReason?: string;
  reopenedReason?: string;
  isArchived: boolean;
  isRecurring: boolean;
  recurrenceRule?: 'daily' | 'weekly' | 'biweekly' | 'monthly';
  submittedForReviewAt?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  version?: number;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  priority: 'normal' | 'high' | 'critical';
  isRead: boolean;
  relatedTaskId?: string;
  relatedTeamId?: string;
  relatedProjectId?: string;
  actorId?: string;
  createdAt: string;
}

export interface StrategicApproval {
  id: string;
  title: string;
  description: string;
  requestedById: string;
  projectId: string;
  impact: 'high' | 'critical';
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  decidedAt?: string;
}

export interface WeeklyReportDraft {
  id: string;
  employeeId: string;
  weekLabel: string;
  summaryText: string;
  completedTaskIds: string[];
  hoursLogged: number;
  status: 'draft' | 'submitted';
  updatedAt: string;
  submittedAt?: string;
}

export interface DemoAccountPreset {
  label: string;
  subtitle: string;
  employeeId: string;
  email: string;
  passwordHint: string;
  role: Role;
}
