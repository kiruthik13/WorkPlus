import { ApiError, apiRequest, isBackendApiEnabled } from './apiClient';
import { clearAllProtectedCaches } from './queryClient';
import { clearSessionTokens, loadSessionTokens, saveSessionTokens } from './tokenStorage';
import { Role } from '@/types/domain';

export interface BackendAuthenticatedActor {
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

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt?: number;
  actor: BackendAuthenticatedActor;
}

export async function loginWithBackendApi(
  email: string,
  password: string,
): Promise<BackendAuthenticatedActor> {
  const res = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), password },
    skipAuth: true,
  });

  await saveSessionTokens({
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
  });

  return res.actor;
}

export async function restoreBackendSession(): Promise<BackendAuthenticatedActor | null> {
  if (!isBackendApiEnabled()) return null;
  const tokens = await loadSessionTokens();
  if (!tokens?.accessToken) return null;
  try {
    return await apiRequest<BackendAuthenticatedActor>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status)) await clearSessionTokens();
    clearAllProtectedCaches();
    return null;
  }
}

export async function logoutBackendSession(): Promise<void> {
  if (isBackendApiEnabled()) {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Best-effort revocation; always clear local credentials & caches
    }
  }
  await clearSessionTokens();
  clearAllProtectedCaches();
}

export function changePasswordApi(
  currentPassword: string,
  newPassword: string,
) {
  return apiRequest<{ changed: boolean }>('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
}
