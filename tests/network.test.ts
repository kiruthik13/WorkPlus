import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MockNetworkAccessService } from '@/features/network/NetworkAccessService';
import { evaluateRouteAccess, isProtectedSegment } from '@/features/network/NetworkAccessGuard';
import { useAppStore } from '@/stores/useAppStore';

vi.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    default: {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: async (k: string) => {
        store.delete(k);
      },
    },
  };
});

describe('Intranet Network Access Service & Scenarios', () => {
  it('authorizes company Wi-Fi and company Wi-Fi without public internet', async () => {
    const svc = new MockNetworkAccessService({ allowSimulator: true, initialScenario: 'authorized_company_wifi' });
    const res1 = await svc.verifyAccess(true);
    expect(res1.state).toBe('AUTHORIZED_NETWORK');
    expect(res1.isAuthorized).toBe(true);
    expect(res1.serverChallengePassed).toBe(true);

    svc.setScenario('company_wifi_no_internet');
    const res2 = await svc.verifyAccess(true);
    expect(res2.state).toBe('AUTHORIZED_NETWORK');
    expect(res2.isAuthorized).toBe(true);
    expect(res2.serverChallengePassed).toBe(true);
  });

  it('rejects home Wi-Fi, mobile data, personal hotspot, and guest Wi-Fi', async () => {
    const svc = new MockNetworkAccessService({ allowSimulator: true });
    for (const scenario of ['home_wifi', 'mobile_data', 'personal_hotspot', 'guest_wifi'] as const) {
      svc.setScenario(scenario);
      const res = await svc.verifyAccess(true);
      expect(res.state).toBe('UNAUTHORIZED_NETWORK');
      expect(res.isAuthorized).toBe(false);
    }
  });

  it('handles disconnection, internal server failure, invalid server identity, and permission denied', async () => {
    const svc = new MockNetworkAccessService({ allowSimulator: true });

    svc.setScenario('disconnected');
    expect((await svc.verifyAccess(true)).state).toBe('NETWORK_DISCONNECTED');

    svc.setScenario('internal_server_failure');
    expect((await svc.verifyAccess(true)).state).toBe('SERVER_UNREACHABLE');

    svc.setScenario('invalid_server_identity');
    expect((await svc.verifyAccess(true)).state).toBe('SERVER_IDENTITY_INVALID');

    svc.setScenario('authorized_company_wifi');
    svc.setPermissionDenied(true);
    expect((await svc.verifyAccess(true)).state).toBe('NETWORK_PERMISSION_DENIED');
  });

  it('supports session expiry and revalidation upon reconnection', async () => {
    const svc = new MockNetworkAccessService({ allowSimulator: true, initialScenario: 'authorized_company_wifi' });
    svc.setSessionExpired(true);

    const expired = await svc.verifyAccess(true);
    expect(expired.state).toBe('SESSION_EXPIRED');
    expect(expired.isAuthorized).toBe(false);

    svc.setSessionExpired(false);
    const revalidated = await svc.verifyAccess(true);
    expect(revalidated.state).toBe('AUTHORIZED_NETWORK');
    expect(revalidated.isAuthorized).toBe(true);
  });

  it('prevents production simulator bypass when allowSimulator is false', async () => {
    const prodSvc = new MockNetworkAccessService({ allowSimulator: false, initialScenario: 'authorized_company_wifi' });
    expect(prodSvc.isSimulatorEnabled).toBe(false);

    prodSvc.setScenario('company_wifi_no_internet');
    const res = await prodSvc.verifyAccess(true);
    expect(res.isAuthorized).toBe(false);
    expect(res.state).toBe('UNAUTHORIZED_NETWORK');
    expect(res.isSimulated).toBe(false);
  });
});

describe('Network Route Guard & Deep-Link Protection', () => {
  it('blocks protected routes and deep links when network is unauthorized', () => {
    expect(isProtectedSegment('(cto)')).toBe(true);
    expect(isProtectedSegment('task')).toBe(true);

    for (const seg of ['(cto)', '(manager)', '(team-lead)', '(member)', 'task', 'team', 'employee', 'notifications', '(auth)']) {
      const decision = evaluateRouteAccess({
        networkState: 'UNAUTHORIZED_NETWORK',
        hasActiveSession: true,
        userRole: 'cto',
        topSegment: seg,
      });
      expect(decision.allowed).toBe(false);
      expect(decision.redirectTo).toBe('/(network)/verify');
    }
  });

  it('routes Splash -> Network -> Login -> Role Dashboard in order', () => {
    // Authorized network, no session -> Welcome/Login
    const toAuth = evaluateRouteAccess({
      networkState: 'AUTHORIZED_NETWORK',
      hasActiveSession: false,
      topSegment: '(network)',
    });
    expect(toAuth.allowed).toBe(false);
    expect(toAuth.redirectTo).toBe('/(auth)/welcome');

    // Authorized network + Member session trying to access CTO -> Member Home
    const crossRole = evaluateRouteAccess({
      networkState: 'AUTHORIZED_NETWORK',
      hasActiveSession: true,
      userRole: 'member',
      topSegment: '(cto)',
    });
    expect(crossRole.allowed).toBe(false);
    expect(crossRole.redirectTo).toBe('/(member)');

    // Authorized network + Member session accessing deep link task/[id] -> Allowed
    const deepLinkAllowed = evaluateRouteAccess({
      networkState: 'AUTHORIZED_NETWORK',
      hasActiveSession: true,
      userRole: 'member',
      topSegment: 'task',
    });
    expect(deepLinkAllowed.allowed).toBe(true);
  });
});

describe('Store Protection, Timer Reconciliation & Account Switching on Network Loss', () => {
  beforeEach(async () => {
    await useAppStore.getState().resetDemoData();
    useAppStore.getState().setNetworkAuthorized(true);
  });

  it('reconciles active work timer safely and blocks task mutations when network is lost', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mem-1', true);
    useAppStore.getState().startTimer('task-mem1-ind-1');
    expect(useAppStore.getState().activeTimer?.isRunning).toBe(true);

    // Simulate network loss
    useAppStore.getState().setNetworkAuthorized(false);

    // Timer is safely paused, not lost
    const timer = useAppStore.getState().activeTimer;
    expect(timer?.isRunning).toBe(false);
    expect(timer?.startedAtMs).toBeNull();

    // Protected mutations are blocked while disconnected/unauthorized
    const createRes = useAppStore.getState().createTask({
      title: 'Blocked Offline Task',
      description: 'Should fail while unauthorized',
      projectId: 'proj-api',
      category: 'individual',
      owningTeamId: 'team-backend',
      ownerId: 'emp-mem-1',
      assigneeId: 'emp-mem-1',
      priority: 'medium',
      startDate: '2026-12-14',
      dueDate: '2026-12-16',
      estimatedHours: 2,
      requiresReview: false,
      visibility: 'private',
    });
    expect(createRes.ok).toBe(false);
    expect(createRes.error).toContain('intranet');

    const transitionRes = useAppStore.getState().transitionTaskStatus('task-mem1-ind-1', 'completed');
    expect(transitionRes.ok).toBe(false);

    // Restore network authorization -> mutations succeed again
    useAppStore.getState().setNetworkAuthorized(true);
    const restoredCreate = useAppStore.getState().createTask({
      title: 'Allowed Online Task',
      description: 'Succeeds after intranet verification',
      projectId: 'proj-api',
      category: 'individual',
      owningTeamId: 'team-backend',
      ownerId: 'emp-mem-1',
      assigneeId: 'emp-mem-1',
      priority: 'medium',
      startDate: '2026-12-14',
      dueDate: '2026-12-16',
      estimatedHours: 2,
      requiresReview: false,
      visibility: 'private',
    });
    expect(restoredCreate.ok).toBe(true);
  });
});
