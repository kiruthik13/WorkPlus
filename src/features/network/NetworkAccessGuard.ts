import { Role } from '@/types/domain';
import { NetworkAccessState } from './types';

const ROLE_GROUP_MAP: Record<Role, string> = {
  cto: '(cto)',
  manager: '(manager)',
  team_lead: '(team-lead)',
  member: '(member)',
};

const ROLE_HOME_MAP: Record<Role, string> = {
  cto: '/(cto)',
  manager: '/(manager)',
  team_lead: '/(team-lead)',
  member: '/(member)',
};

const ROLE_GROUPS = new Set(['(cto)', '(manager)', '(team-lead)', '(member)']);
const PROTECTED_SHARED_SEGMENTS = new Set(['task', 'team', 'project', 'employee', 'notifications', 'admin', 'intelligence']);

export function isProtectedSegment(topSegment: string | undefined): boolean {
  if (!topSegment) return false;
  return ROLE_GROUPS.has(topSegment) || PROTECTED_SHARED_SEGMENTS.has(topSegment);
}

export interface RouteAccessDecision {
  allowed: boolean;
  redirectTo: string | null;
}

/**
 * Pure route guard evaluator:
 * Enforces Splash -> Network Verification -> Login -> Role Authorization -> Dashboard.
 */
export function evaluateRouteAccess(params: {
  networkState: NetworkAccessState;
  hasActiveSession: boolean;
  userRole?: Role;
  topSegment?: string;
  subSegment?: string;
}): RouteAccessDecision {
  const { networkState, hasActiveSession, userRole, topSegment, subSegment } = params;

  // 1. Intranet gate: block all auth, dashboard, and deep-linked protected routes until verified
  if (networkState !== 'AUTHORIZED_NETWORK') {
    if (topSegment === '(network)') {
      return { allowed: true, redirectTo: null };
    }
    return { allowed: false, redirectTo: '/(network)/verify' };
  }

  // 2. Network is authorized, but user has no active session
  if (!hasActiveSession || !userRole) {
    if (topSegment === '(auth)') {
      return { allowed: true, redirectTo: null };
    }
    return { allowed: false, redirectTo: '/(auth)/welcome' };
  }

  // 3. Network & session are both valid -> enforce role-scoped group
  const expectedGroup = ROLE_GROUP_MAP[userRole];
  if (topSegment === '(auth)' || topSegment === '(network)' || !topSegment) {
    return { allowed: false, redirectTo: ROLE_HOME_MAP[userRole] };
  }
  if (ROLE_GROUPS.has(topSegment) && topSegment !== expectedGroup) {
    return { allowed: false, redirectTo: ROLE_HOME_MAP[userRole] };
  }
  if (topSegment === 'admin') {
    const allowedTeamLeadProvision = userRole === 'team_lead' && subSegment === 'provision';
    if (userRole !== 'cto' && userRole !== 'manager' && !allowedTeamLeadProvision) {
      return { allowed: false, redirectTo: ROLE_HOME_MAP[userRole] };
    }
  }

  return { allowed: true, redirectTo: null };
}
