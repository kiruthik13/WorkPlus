import { canEditTask, canReviewTask } from '@/permissions/rbac';
import { Employee, Task, TaskActivity, TaskStatus, Team } from '@/types/domain';

export const ALLOWED_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  draft: ['todo', 'cancelled'],
  todo: ['in_progress', 'blocked', 'cancelled'],
  in_progress: ['in_review', 'blocked', 'completed', 'cancelled'],
  blocked: ['in_progress', 'cancelled'],
  in_review: ['completed', 'rework_required'],
  rework_required: ['in_progress', 'cancelled'],
  completed: ['in_progress'], // Reopen requires reason
  cancelled: ['todo'], // Reopen requires reason
};

export interface TransitionContext {
  reason?: string;
  feedback?: string;
  revisedProgress?: number;
}

export interface TransitionValidationResult {
  valid: boolean;
  error?: string;
}

export function getIncompleteSubtasks(parentTaskId: string, allTasks: Task[]): Task[] {
  return allTasks.filter(
    (t) =>
      t.parentTaskId === parentTaskId &&
      !t.isArchived &&
      t.status !== 'completed' &&
      t.status !== 'cancelled',
  );
}

export function validateTransition(
  actor: Employee,
  task: Task,
  nextStatus: TaskStatus,
  allTasks: Task[],
  allEmployees: Employee[],
  teams: Team[],
  context: TransitionContext = {},
): TransitionValidationResult {
  if (task.status === nextStatus) {
    return { valid: false, error: 'Task is already in this status.' };
  }

  const allowedNext = ALLOWED_TRANSITIONS[task.status] ?? [];
  if (!allowedNext.includes(nextStatus)) {
    return {
      valid: false,
      error: `Invalid transition from "${task.status}" to "${nextStatus}".`,
    };
  }

  // Review approval or rejection checks
  if (task.status === 'in_review' && (nextStatus === 'completed' || nextStatus === 'rework_required')) {
    if (actor.id === task.assigneeId || actor.id === task.ownerId) {
      return {
        valid: false,
        error: 'Self-approval is not permitted. Another authorized reviewer must approve or reject this work.',
      };
    }
    if (!canReviewTask(actor, task, allEmployees, teams)) {
      return {
        valid: false,
        error: 'You do not have review authority for this task.',
      };
    }
    if (nextStatus === 'rework_required' && !context.feedback?.trim()) {
      return {
        valid: false,
        error: 'Review feedback is required when requesting rework.',
      };
    }
  } else {
    if (!canEditTask(actor, task, allEmployees, teams)) {
      return {
        valid: false,
        error: 'You do not have permission to update this task.',
      };
    }
  }

  // Review-required tasks cannot bypass approval
  if (task.requiresReview && task.status === 'in_progress' && nextStatus === 'completed') {
    return {
      valid: false,
      error: 'This task requires review. Submit it to "In Review" before completion.',
    };
  }

  // Blocked tasks require a reason
  if (nextStatus === 'blocked' && !context.reason?.trim()) {
    return {
      valid: false,
      error: 'A blocker reason is required when marking a task as Blocked.',
    };
  }

  // Reopened tasks require a reason
  if ((task.status === 'completed' || task.status === 'cancelled') && !context.reason?.trim()) {
    return {
      valid: false,
      error: 'A reason is required to reopen a completed or cancelled task.',
    };
  }

  // Parent tasks must not complete before required subtasks are completed
  if (nextStatus === 'completed' || (task.requiresReview && nextStatus === 'in_review')) {
    const incompleteSubtasks = getIncompleteSubtasks(task.id, allTasks);
    if (incompleteSubtasks.length > 0) {
      return {
        valid: false,
        error: `Cannot mark parent task as ${nextStatus.replace('_', ' ')} while ${incompleteSubtasks.length} subtask(s) remain incomplete.`,
      };
    }
  }

  return { valid: true };
}

function computeReopenedProgress(task: Task, revisedProgress?: number): number {
  if (typeof revisedProgress === 'number' && Number.isFinite(revisedProgress)) {
    return Math.max(0, Math.min(99, Math.round(revisedProgress)));
  }
  if (task.checklist.length > 0) {
    const done = task.checklist.filter((c) => c.completed).length;
    return Math.min(99, Math.round((done / task.checklist.length) * 100));
  }
  if (task.estimatedHours !== null && Number.isFinite(task.estimatedHours) && task.estimatedHours > 0) {
    return Math.min(95, Math.round((task.actualHours / task.estimatedHours) * 100));
  }
  return 0;
}

export function applyTaskTransition(
  actor: Employee,
  task: Task,
  nextStatus: TaskStatus,
  context: TransitionContext = {},
  nowIso: string = new Date().toISOString(),
): Task {
  const isReopen = task.status === 'completed' || task.status === 'cancelled';
  const reopenDetail =
    isReopen && task.completedAt
      ? `${context.reason?.trim() ?? 'Reopened'} (Previously completed ${task.completedAt.slice(0, 10)})`
      : context.reason?.trim() || context.feedback?.trim();

  const activity: TaskActivity = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId: actor.id,
    action:
      nextStatus === 'completed' && task.status === 'in_review'
        ? 'Approved and completed task'
        : nextStatus === 'rework_required'
          ? 'Requested rework'
          : nextStatus === 'blocked'
            ? 'Flagged task as Blocked'
            : isReopen
              ? 'Reopened task'
              : `Moved task to ${nextStatus.replace('_', ' ')}`,
    fromStatus: task.status,
    toStatus: nextStatus,
    detail: reopenDetail,
    timestamp: nowIso,
  };

  const reviewHistory = [...task.reviewHistory];
  if (task.status === 'in_review' && (nextStatus === 'completed' || nextStatus === 'rework_required')) {
    reviewHistory.push({
      id: `rev-${Date.now()}`,
      reviewerId: actor.id,
      decision: nextStatus === 'completed' ? 'approved' : 'rework_required',
      feedback:
        context.feedback?.trim() ||
        (nextStatus === 'completed' ? 'Approved against acceptance criteria.' : 'Rework requested.'),
      submittedAt: task.submittedForReviewAt ?? task.updatedAt,
      reviewedAt: nowIso,
    });
  }

  return {
    ...task,
    status: nextStatus,
    progress:
      nextStatus === 'completed'
        ? 100
        : nextStatus === 'in_review'
          ? Math.max(task.progress, 95)
          : isReopen && nextStatus === 'in_progress'
            ? computeReopenedProgress(task, context.revisedProgress)
            : nextStatus === 'in_progress' && task.progress === 0
              ? 15
              : task.progress,
    blockerReason: nextStatus === 'blocked' ? context.reason?.trim() : nextStatus === 'in_progress' ? undefined : task.blockerReason,
    reopenedReason:
      task.status === 'completed' || task.status === 'cancelled' ? context.reason?.trim() : task.reopenedReason,
    submittedForReviewAt: nextStatus === 'in_review' ? nowIso : task.submittedForReviewAt,
    completedAt: nextStatus === 'completed' ? nowIso : nextStatus === 'in_progress' ? undefined : task.completedAt,
    updatedAt: nowIso,
    reviewHistory,
    activityHistory: [activity, ...task.activityHistory],
  };
}
