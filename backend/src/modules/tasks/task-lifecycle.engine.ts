import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuthenticatedActor, ROLE_RANK, TaskStatus } from '../../common/types/domain.types';

export const ALLOWED_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  draft: ['todo', 'cancelled'],
  todo: ['in_progress', 'blocked', 'cancelled'],
  in_progress: ['blocked', 'in_review', 'completed', 'cancelled'],
  blocked: ['in_progress', 'todo', 'cancelled'],
  in_review: ['completed', 'rework_required'],
  rework_required: ['in_progress', 'cancelled'],
  completed: ['in_progress'],
  cancelled: ['todo'],
};

export interface TransitionValidationInput {
  fromStatus: TaskStatus;
  toStatus: TaskStatus;
  requiresReview: boolean;
  assigneeId: string;
  ownerId: string;
  actor: AuthenticatedActor;
  reason?: string;
  reviewFeedback?: string;
  hasIncompleteSubtasks: boolean;
  hasIncompleteDependencies: boolean;
  revisedProgressPercent?: number;
  checklistTotal: number;
  checklistDone: number;
}

export function validateTaskTransition(input: TransitionValidationInput): {
  progressPercent?: number;
  progressReassessmentRequired: boolean;
} {
  const allowed = ALLOWED_TRANSITIONS[input.fromStatus] ?? [];
  if (!allowed.includes(input.toStatus)) {
    throw new BadRequestException(
      `Invalid status transition from '${input.fromStatus}' to '${input.toStatus}'.`,
    );
  }

  if (input.toStatus === 'blocked' && !input.reason?.trim()) {
    throw new BadRequestException('A blocker reason is required when blocking a task.');
  }

  if (input.fromStatus === 'completed' && input.toStatus === 'in_progress') {
    if (!input.reason?.trim()) {
      throw new BadRequestException('A reason is required when reopening a completed task.');
    }
  }

  if (input.toStatus === 'cancelled' && !input.reason?.trim()) {
    throw new BadRequestException('A reason is required when cancelling a task.');
  }

  if (input.toStatus === 'in_progress' && input.hasIncompleteDependencies) {
    throw new BadRequestException(
      'Cannot start task while upstream dependencies remain incomplete.',
    );
  }

  if (input.toStatus === 'completed') {
    if (input.hasIncompleteSubtasks) {
      throw new BadRequestException(
        'Parent task cannot be completed before all child subtasks are completed.',
      );
    }

    if (input.requiresReview && input.fromStatus !== 'in_review') {
      throw new BadRequestException(
        'Review-required tasks cannot bypass review and must transition through in_review.',
      );
    }
  }

  if (input.fromStatus === 'in_review') {
    // Enforce no self-approval and minimum reviewer rank
    if (input.actor.profileId === input.assigneeId) {
      throw new ForbiddenException(
        'Assignees cannot approve or reject their own review-required work.',
      );
    }
    if (ROLE_RANK[input.actor.role] < ROLE_RANK.team_lead) {
      throw new ForbiddenException('Only Team Leads, Managers, or CTO can review tasks.');
    }
    if (input.toStatus === 'rework_required' && !input.reviewFeedback?.trim()) {
      throw new BadRequestException('Review feedback is required when requesting rework.');
    }
  }

  // Reopened progress calculation: checklist-derived or explicit revisedProgressPercent; never arbitrary 75%
  if (input.fromStatus === 'completed' && input.toStatus === 'in_progress') {
    if (typeof input.revisedProgressPercent === 'number') {
      return {
        progressPercent: input.revisedProgressPercent,
        progressReassessmentRequired: false,
      };
    }
    if (input.checklistTotal > 0) {
      return {
        progressPercent: Math.round((input.checklistDone / input.checklistTotal) * 100),
        progressReassessmentRequired: false,
      };
    }
    return {
      progressPercent: undefined,
      progressReassessmentRequired: true,
    };
  }

  if (input.toStatus === 'completed') {
    return { progressPercent: 100, progressReassessmentRequired: false };
  }

  if (input.toStatus === 'in_review') {
    const nextProgress =
      input.checklistTotal > 0
        ? Math.round((input.checklistDone / input.checklistTotal) * 100)
        : 100;
    return { progressPercent: nextProgress, progressReassessmentRequired: false };
  }

  return { progressPercent: undefined, progressReassessmentRequired: false };
}
