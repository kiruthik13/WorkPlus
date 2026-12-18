import { BackendNetworkAccessService } from '@/features/network/BackendNetworkAccessService';
import { getSecureStore } from './tokenStorage';
import { ApiError, apiRequest, TransportError } from './apiClient';
import { Task, TaskStatus } from '@/types/domain';

export type Edit = { conflict?: boolean; taskId: string; body: ReturnType<typeof taskEditBody> };
export function taskEditBody(patch: Partial<Task>, version: number | undefined) {
  return {
    version,
    title: patch.title,
    description: patch.description,
    priority: patch.priority,
    dueDate: patch.dueDate,
    estimatedMinutes: patch.estimatedHours == null ? undefined : Math.round(patch.estimatedHours * 60),
    progressPercent: patch.progress,
    visibility: patch.visibility,
  };
}

export function retryable(error: unknown) {
  return error instanceof TransportError ||
    (error instanceof ApiError && [408, 429, 502, 503, 504].includes(error.status));
}

// Never put company edits in unencrypted AsyncStorage. Web retries live only in this session.
export class PendingTaskEdits {
  private readonly storage = getSecureStore();
  private edits: Edit[] = [];
  private loaded = false;
  private tail = Promise.resolve();

  constructor(private readonly key: string) {}

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.tail.then(async () => {
      if (!this.loaded) {
        const saved = await this.storage?.getItemAsync(this.key);
        if (saved) this.edits = JSON.parse(saved);
        this.loaded = true;
      }
      return operation();
    });
    this.tail = run.then(() => undefined, () => undefined);
    return run;
  }

  private async commit(edits: Edit[]) {
    if (this.storage) {
      if (edits.length) await this.storage.setItemAsync(this.key, JSON.stringify(edits));
      else await this.storage.deleteItemAsync(this.key);
    }
    this.edits = edits;
  }

  enqueue(edit: Edit) {
    return this.exclusive(async () => {
      if (!edit.body.version || this.edits.some(item => item.taskId === edit.taskId && !item.conflict)) {
        throw new Error('Refresh this task before submitting another edit.');
      }
      await this.commit([...this.edits.filter(item => item.taskId !== edit.taskId), edit]);
      return this.storage ? 'Edit queued. It will retry on the verified network.'
        : 'Edit queued in memory. Keep this session open until the network reconnects.';
    });
  }

  discard(taskId: string) {
    return this.exclusive(() => this.commit(this.edits.filter(item => item.taskId !== taskId)));
  }

  get conflicts() {
    return this.edits.filter(item => item.conflict);
  }

  flush(signal: AbortSignal, verify?: () => Promise<boolean>) {
    return this.exclusive(async () => {
      const conflicts: string[] = [];
      if (signal.aborted || !this.edits.some(edit => !edit.conflict)) return conflicts;
      const authorized = verify ? await verify() :
        (await new BackendNetworkAccessService().verifyAccess(true)).isAuthorized;
      if (!authorized) throw new TransportError('Pending edits require the verified company network.');
      for (const edit of [...this.edits]) {
        if (signal.aborted) break;
        if (edit.conflict) continue;
        try {
          await apiRequest('/tasks/' + edit.taskId, { method: 'PATCH', body: edit.body, signal });
        } catch (err) {
          if (signal.aborted || !(err instanceof ApiError) || ![400, 403, 404, 409, 422].includes(err.status)) throw err;
          // A rejected version must never be replayed against a newer task.
          conflicts.push(edit.taskId);
          if (err.status === 409 || err.status === 400 || err.status === 422) {
            await this.commit(this.edits.map(item => item === edit ? { ...item, conflict: true } : item));
            continue;
          }
        }
        await this.commit(this.edits.filter(item => item !== edit));
      }
      return conflicts;
    });
  }

  clear() {
    return this.exclusive(() => this.commit([]));
  }
}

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
    try {
      await onSuccessRefresh();
    } catch {
      onError('Saved, but the latest data could not be loaded. Pull to refresh.');
    }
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
