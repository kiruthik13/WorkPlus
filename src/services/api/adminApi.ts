import { apiRequest } from './apiClient';
import { Role } from '@/types/domain';

export interface ProvisionEmployeePayload {
  employeeCode: string;
  name: string;
  email: string;
  title: string;
  role: Role;
  teamId?: string;
  managerId?: string;
  weeklyCapacityMinutes?: number;
  skills?: string[];
  experienceYears?: number;
}

export interface AuditLogRecord {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface OrganizationSettingsRecord {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  working_days: string[];
  standard_working_hours: number;
  default_weekly_capacity_minutes: number;
  require_review_by_default: boolean;
  updated_at: string;
}

export interface ImpactPreviewRecord {
  employeeId: string;
  ownedActiveTasks: number;
  assignedActiveTasks: number;
  pendingReviews: number;
  directReports: number;
  ledOrManagedTeams: number;
  activeWorkSessions: number;
}

export function provisionEmployeeApi(payload: ProvisionEmployeePayload) {
  return apiRequest('/users/provision', { method: 'POST', body: payload });
}

export function deactivateEmployeeApi(id: string, reason: string) {
  return apiRequest(`/users/${id}/deactivate`, {
    method: 'POST',
    body: { reason },
  });
}

export function activateEmployeeApi(id: string) {
  return apiRequest(`/users/${id}/activate`, { method: 'POST', body: {} });
}

export function previewEmployeeImpactApi(id: string) {
  return apiRequest<ImpactPreviewRecord>(`/users/${id}/role-change/preview`, {
    method: 'POST',
    body: {},
  });
}

export function revokeEmployeeSessionsApi(id: string) {
  return apiRequest(`/users/${id}/revoke-sessions`, { method: 'POST', body: {} });
}

export function initiateRecoveryApi(id: string) {
  return apiRequest(`/users/${id}/recovery`, { method: 'POST', body: {} });
}

export function fetchAuditLogsApi(action?: string) {
  const query = action ? `?action=${encodeURIComponent(action)}` : '';
  return apiRequest<AuditLogRecord[]>(`/audit${query}`);
}

export function fetchOrganizationSettingsApi() {
  return apiRequest<OrganizationSettingsRecord>('/organization/settings');
}

export function updateOrganizationSettingsApi(
  payload: Partial<{
    name: string;
    timezone: string;
    standardWorkingHours: number;
    defaultWeeklyCapacityMinutes: number;
    requireReviewByDefault: boolean;
  }>,
) {
  return apiRequest<OrganizationSettingsRecord>('/organization/settings', {
    method: 'PATCH',
    body: payload,
  });
}

export function updateEmployeeApi(
  id: string,
  payload: Partial<{
    employeeCode: string;
    name: string;
    title: string;
    availability: string;
    weeklyCapacityMinutes: number;
    plannedLeaveMinutes: number;
    skills: string[];
  }>,
) {
  return apiRequest(`/users/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function createProjectApi(payload: {
  code: string;
  name: string;
  description?: string;
  teamIds?: string[];
  memberIds?: string[];
}) {
  return apiRequest<{ id: string; code: string; name: string }>('/projects', {
    method: 'POST',
    body: payload,
  });
}

export function updateProjectMembersApi(
  projectId: string,
  payload: { addMemberIds?: string[]; removeMemberIds?: string[] },
) {
  return apiRequest<{ projectId: string; memberIds: string[] }>(
    `/projects/${projectId}/members`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
}

export function changeOwnEmailApi(newEmail: string) {
  return apiRequest<{ email: string; emailChangeCount: number; remainingChanges: number }>(
    '/users/me/change-email',
    {
      method: 'POST',
      body: { newEmail },
    },
  );
}

export interface EmployeeActivityResponse {
  employeeId: string;
  lastLoginAt: string | null;
  weeklyCapacityHours: number;
  weekStartIso: string;
  loggedThisWeekMinutes: number;
  lastWorkedAt: string | null;
  activeSession: {
    id: string;
    taskId: string;
    taskCode: string;
    taskTitle: string;
    status: 'active' | 'paused';
    startedAt: string;
    accumulatedSeconds: number;
  } | null;
  recentLogs: {
    id: string;
    taskId: string;
    taskCode: string;
    taskTitle: string;
    loggedMinutes: number;
    note: string;
    loggedAt: string;
  }[];
  recentLogins: {
    id: string;
    createdAt: string;
  }[];
}

export function fetchEmployeeActivityApi(id: string) {
  return apiRequest<EmployeeActivityResponse>(`/users/${id}/activity`);
}
