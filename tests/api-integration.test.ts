import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.mock('react-native', () => ({
  Platform: { OS: 'web' },
}));

vi.mock('expo-secure-store', () => ({
  setItemAsync: vi.fn(),
  getItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

import { BackendNetworkAccessService } from '@/features/network/BackendNetworkAccessService';
import {
  saveSessionTokens,
  loadSessionTokens,
  clearSessionTokens,
} from '@/services/api/tokenStorage';
import { apiRequest, ApiError } from '@/services/api/apiClient';

describe('Phase 4 Frontend-to-Backend API Integration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await clearSessionTokens();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('stores, loads, and clears session tokens cleanly', async () => {
    await saveSessionTokens({
      accessToken: 'acc-123',
      refreshToken: 'ref-456',
    });
    const loaded = await loadSessionTokens();
    expect(loaded).toEqual({ accessToken: 'acc-123', refreshToken: 'ref-456' });

    await clearSessionTokens();
    expect(await loadSessionTokens()).toBeNull();
  });

  it('BackendNetworkAccessService authorizes when server identity & DB health match', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'AUTHORIZED_NETWORK',
          serverIdentity: 'workpulse-intranet-v1',
          databaseReachable: true,
          timestamp: new Date().toISOString(),
        }),
        { status: 200 },
      ),
    );

    const svc = new BackendNetworkAccessService();
    expect(svc.isSimulatorEnabled).toBe(false);
    const result = await svc.verifyAccess(false);
    expect(result.state).toBe('AUTHORIZED_NETWORK');
    expect(result.isAuthorized).toBe(true);
    expect(result.isSimulated).toBe(false);
  });

  it('BackendNetworkAccessService fails closed when server identity mismatches', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'AUTHORIZED_NETWORK',
          serverIdentity: 'rogue-server',
          databaseReachable: true,
          timestamp: new Date().toISOString(),
        }),
        { status: 200 },
      ),
    );

    const svc = new BackendNetworkAccessService();
    const result = await svc.verifyAccess(false);
    expect(result.state).toBe('SERVER_IDENTITY_INVALID');
    expect(result.isAuthorized).toBe(false);
  });

  it('BackendNetworkAccessService fails closed when internal API is unreachable', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

    const svc = new BackendNetworkAccessService();
    const result = await svc.verifyAccess(false);
    expect(result.state).toBe('SERVER_UNREACHABLE');
    expect(result.isAuthorized).toBe(false);
  });

  it('apiRequest attaches Bearer token and throws ApiError on non-2xx responses', async () => {
    await saveSessionTokens({
      accessToken: 'jwt-abc',
      refreshToken: 'ref-xyz',
    });

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: 'Forbidden role' }), { status: 403 }),
    );

    await expect(apiRequest('/tasks')).rejects.toBeInstanceOf(ApiError);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/tasks'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-abc',
        }),
      }),
    );
  });
});
