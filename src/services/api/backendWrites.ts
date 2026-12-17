import { apiRequest } from './apiClient';
import { TaskStatus } from '@/types/domain';

export async function dispatchBackendWrite(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body: unknown,
  onSuccessRefresh: () => Promise<void>,
  onError: (msg: string) => void,
  idempotencyKey?: string,
): Promise<boolean> {
  try {
    await apiRequest(path, { method, body, idempotencyKey });
    await onSuccessRefresh();
    return true;
  } catch (err) {
    onError(err instanceof Error ? err.message : 'Backend operation failed.');
    return false;
  }
}

export function mapTransitionBody(
  nextStatus: TaskStatus,
  version: number,
  reason?: string,
  reviewFeedback?: string,
  revisedProgressPercent?: number,
) {
  return {
    toStatus: nextStatus,
    version,
    reason,
    reviewFeedback,
    revisedProgressPercent,
  };
}
