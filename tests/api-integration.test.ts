import * as client from '@/services/api/apiClient';
import { TaskPages, WorkspaceSync, reconcileWorkspace } from '@/services/api/backendSync';
import { PendingTaskEdits, taskEditBody } from '@/services/api/backendWrites';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { BackendNetworkAccessService } from '@/features/network/BackendNetworkAccessService';
import {
  saveSessionTokens,
  loadSessionTokens,
  clearSessionTokens,
} from '@/services/api/tokenStorage';
import { apiRequest, ApiError } from '@/services/api/apiClient';

vi.mock('react-native', () => ({
  Platform: { OS: 'web' },
}));

vi.mock('expo-secure-store', () => ({
  setItemAsync: vi.fn(),
  getItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

describe('Phase 4 Frontend-to-Backend API Integration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await clearSessionTokens();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('reuses unchanged task pages and drops removed rows without losing due-date order', async () => {
    const request = vi.spyOn(client, 'apiRequest');
    const pages = new TaskPages();
    const fingerprint = 'a'.repeat(64);
    const first = { id: 'a', due_date: '2026-12-15' };
    const second = { id: 'b', due_date: '2026-12-12' };
    request.mockResolvedValueOnce({ items: [first], next: 'a', fingerprint })
      .mockResolvedValueOnce({ items: [second], next: null, fingerprint: 'b'.repeat(64) })
      .mockResolvedValueOnce({ items: null, next: null, fingerprint });
    const before = await pages.read();
    expect(before.map(t => t.id)).toEqual(['b', 'a']);
    const after = await pages.read();
    expect(after).toHaveLength(1);
    expect(after[0]).toBe(before[1]);
    expect(request.mock.calls[2][0]).toContain('known=' + fingerprint);
  });

  it('does not publish a partial cache or follow a looping cursor', async () => {
    const request = vi.spyOn(client, 'apiRequest');
    const pages = new TaskPages();
    const response = { items: [{ id: 'a' }], next: 'a', fingerprint: 'a'.repeat(64) };
    request.mockResolvedValueOnce(response).mockResolvedValueOnce(response).mockResolvedValueOnce([]);
    await expect(pages.read()).rejects.toThrow('Invalid task page');
    await pages.read();
    expect(request.mock.calls[2][0]).not.toContain('known=');
  });

  it('coalesces repeated reads and runs one trailing refresh for writes', async () => {
    const requests = vi.spyOn(client, 'apiRequest').mockResolvedValue([]);
    const sync = new WorkspaceSync();
    const apply = vi.fn();
    await Promise.all([sync.refresh('member', apply), sync.refresh('member', apply)]);
    expect(requests).toHaveBeenCalledTimes(7);
    expect(apply).toHaveBeenCalledTimes(1);
    const data = apply.mock.calls[0][0];
    expect(reconcileWorkspace(data, { ...data, tasks: [] }).tasks).toBe(data.tasks);
    await Promise.all([sync.refresh('member', apply), sync.refresh('member', apply, true), sync.refresh('member', apply, true)]);
    expect(requests).toHaveBeenCalledTimes(21);
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it('ignores late responses after an account switch', async () => {
    vi.spyOn(client, 'apiRequest').mockResolvedValue([]);
    const sync = new WorkspaceSync();
    const apply = vi.fn();
    const pending = sync.refresh('cto', apply);
    sync.stop();
    await pending;
    expect(apply).not.toHaveBeenCalled();
  });

  it('replays a failed edit once and retains a rejected version for review', async () => {
    const queue = new PendingTaskEdits('test-account');
    const signal = new AbortController().signal;
    const edit = { taskId: 'a', body: taskEditBody({ title: 'Changed' }, 4) };
    await queue.enqueue(edit);
    const request = vi.spyOn(client, 'apiRequest')
      .mockRejectedValueOnce(new client.TransportError('offline'))
      .mockResolvedValueOnce({ version: 5 })
      .mockRejectedValueOnce(new ApiError(409, 'Version conflict'));
    await expect(queue.flush(signal, async () => true)).rejects.toThrow('offline');
    await Promise.all([queue.flush(signal, async () => true), queue.flush(signal, async () => true)]);
    expect(request).toHaveBeenCalledTimes(2);
    await queue.enqueue(edit);
    expect(await queue.flush(signal, async () => true)).toEqual(['a']);
    expect(queue.conflicts[0].body.title).toBe('Changed');
    await queue.flush(signal, async () => true);
    expect(request).toHaveBeenCalledTimes(3);
    await queue.discard('a');
    expect(queue.conflicts).toEqual([]);
  });

  it('does not send a queued edit after network authorization is revoked', async () => {
    const queue = new PendingTaskEdits('offline');
    const controller = new AbortController();
    await queue.enqueue({ taskId: 'b', body: taskEditBody({ progress: 25 }, 1) });
    const request = vi.spyOn(client, 'apiRequest');
    await expect(queue.flush(controller.signal, async () => false)).rejects.toThrow('verified');
    controller.abort();
    await queue.flush(controller.signal);
    expect(request).not.toHaveBeenCalled();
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
