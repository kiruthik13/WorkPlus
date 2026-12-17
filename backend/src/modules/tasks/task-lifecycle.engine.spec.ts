import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { validateTaskTransition } from './task-lifecycle.engine';
import { AuthenticatedActor } from '../../common/types/domain.types';

const memberActor: AuthenticatedActor = {
  profileId: 'emp-member-1',
  authUserId: 'auth-member-1',
  organizationId: 'org-1',
  email: 'rohan@workpulse.io',
  name: 'Rohan',
  role: 'member',
  teamId: 'team-1',
  managedTeamIds: [],
  managerId: 'emp-lead-1',
  isActive: true,
};

const leadActor: AuthenticatedActor = {
  ...memberActor,
  profileId: 'emp-lead-1',
  role: 'team_lead',
  managedTeamIds: ['team-1'],
};

describe('TaskLifecycleEngine', () => {
  it('blocks review-required task from bypassing in_review', () => {
    expect(() =>
      validateTaskTransition({
        fromStatus: 'in_progress',
        toStatus: 'completed',
        requiresReview: true,
        assigneeId: memberActor.profileId,
        ownerId: leadActor.profileId,
        actor: memberActor,
        hasIncompleteSubtasks: false,
        hasIncompleteDependencies: false,
        checklistTotal: 0,
        checklistDone: 0,
      }),
    ).toThrow(BadRequestException);
  });

  it('prevents self-approval when task is in_review', () => {
    expect(() =>
      validateTaskTransition({
        fromStatus: 'in_review',
        toStatus: 'completed',
        requiresReview: true,
        assigneeId: leadActor.profileId,
        ownerId: leadActor.profileId,
        actor: leadActor,
        hasIncompleteSubtasks: false,
        hasIncompleteDependencies: false,
        checklistTotal: 0,
        checklistDone: 0,
      }),
    ).toThrow(ForbiddenException);
  });

  it('allows authorized Team Lead to approve member review-required task', () => {
    const res = validateTaskTransition({
      fromStatus: 'in_review',
      toStatus: 'completed',
      requiresReview: true,
      assigneeId: memberActor.profileId,
      ownerId: leadActor.profileId,
      actor: leadActor,
      reviewFeedback: 'Verified tests and logs',
      hasIncompleteSubtasks: false,
      hasIncompleteDependencies: false,
      checklistTotal: 2,
      checklistDone: 2,
    });
    expect(res.progressPercent).toBe(100);
    expect(res.progressReassessmentRequired).toBe(false);
  });

  it('requires blocker reason when transitioning to blocked', () => {
    expect(() =>
      validateTaskTransition({
        fromStatus: 'in_progress',
        toStatus: 'blocked',
        requiresReview: true,
        assigneeId: memberActor.profileId,
        ownerId: leadActor.profileId,
        actor: memberActor,
        reason: '   ',
        hasIncompleteSubtasks: false,
        hasIncompleteDependencies: false,
        checklistTotal: 0,
        checklistDone: 0,
      }),
    ).toThrow(BadRequestException);
  });

  it('computes checklist-derived progress when reopening a completed task instead of arbitrary 75%', () => {
    const res = validateTaskTransition({
      fromStatus: 'completed',
      toStatus: 'in_progress',
      requiresReview: true,
      assigneeId: memberActor.profileId,
      ownerId: leadActor.profileId,
      actor: leadActor,
      reason: 'Regression found in staging',
      hasIncompleteSubtasks: false,
      hasIncompleteDependencies: false,
      checklistTotal: 4,
      checklistDone: 2,
    });
    expect(res.progressPercent).toBe(50);
    expect(res.progressReassessmentRequired).toBe(false);
  });

  it('marks progressReassessmentRequired when reopening without checklist or revisedProgressPercent', () => {
    const res = validateTaskTransition({
      fromStatus: 'completed',
      toStatus: 'in_progress',
      requiresReview: true,
      assigneeId: memberActor.profileId,
      ownerId: leadActor.profileId,
      actor: leadActor,
      reason: 'New compliance requirement',
      hasIncompleteSubtasks: false,
      hasIncompleteDependencies: false,
      checklistTotal: 0,
      checklistDone: 0,
    });
    expect(res.progressPercent).toBeUndefined();
    expect(res.progressReassessmentRequired).toBe(true);
  });

  it('blocks parent task completion when subtasks remain incomplete', () => {
    expect(() =>
      validateTaskTransition({
        fromStatus: 'in_progress',
        toStatus: 'completed',
        requiresReview: false,
        assigneeId: leadActor.profileId,
        ownerId: leadActor.profileId,
        actor: leadActor,
        hasIncompleteSubtasks: true,
        hasIncompleteDependencies: false,
        checklistTotal: 0,
        checklistDone: 0,
      }),
    ).toThrow(BadRequestException);
  });
});
