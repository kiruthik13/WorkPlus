import { TasksService } from './tasks.service';
import { TasksController } from './tasks.controller';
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

  it('sets progress to 100 when submitting for review without checklist items', () => {
    const res = validateTaskTransition({
      fromStatus: 'in_progress',
      toStatus: 'in_review',
      requiresReview: true,
      assigneeId: memberActor.profileId,
      ownerId: leadActor.profileId,
      actor: memberActor,
      hasIncompleteSubtasks: false,
      hasIncompleteDependencies: false,
      checklistTotal: 0,
      checklistDone: 0,
    });
    expect(res.progressPercent).toBe(100);
    expect(res.progressReassessmentRequired).toBe(false);
  });

  it('uses checklist completion ratio when submitting for review with checklist items', () => {
    const res = validateTaskTransition({
      fromStatus: 'in_progress',
      toStatus: 'in_review',
      requiresReview: true,
      assigneeId: memberActor.profileId,
      ownerId: leadActor.profileId,
      actor: memberActor,
      hasIncompleteSubtasks: false,
      hasIncompleteDependencies: false,
      checklistTotal: 4,
      checklistDone: 3,
    });
    expect(res.progressPercent).toBe(75);
    expect(res.progressReassessmentRequired).toBe(false);
  });
});

describe('Task synchronization', () => {
  const query = jest.fn();
  const db = { withActorTransaction: (_actor: AuthenticatedActor, run: (client: { query: typeof query }) => unknown) => run({ query }) };
  const tasks = new TasksService(db as never, {} as never, {} as never);
  const controller = new TasksController(tasks);
  const first = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';
  beforeEach(() => query.mockReset());

  it('bounds page sizes and rejects malformed cursors before accessing the database', () => {
    expect(() => controller.list(memberActor, '201')).toThrow(BadRequestException);
    expect(() => controller.list(memberActor, '10', 'bad')).toThrow(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('returns a cursor, suppresses unchanged payloads and detects attachment changes', async () => {
    const rows = [{ id: first, attachments: [] }, { id: second }];
    query.mockResolvedValue({ rows });
    const page = await controller.list(memberActor, '1');
    expect(page).toMatchObject({ items: [rows[0]], next: first });
    if (Array.isArray(page)) throw new Error('Expected page');
    expect(await controller.list(memberActor, '1', undefined, page.fingerprint)).toMatchObject({ items: null, next: first });
    query.mockResolvedValueOnce({ rows: [{ id: first, attachments: [{ id: 'new' }] }] });
    expect(await controller.list(memberActor, '1', undefined, page.fingerprint)).toMatchObject({ items: [{ id: first }], next: null });
    await controller.list(memberActor, '1', first);
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('ORDER BY id LIMIT'), ['org-1', first, 2]);
    expect(await controller.list(memberActor)).toEqual(rows);
  });

  it('rejects stale edits before updating or auditing', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: first, version: 4 }] });
    await expect(tasks.updateTask(memberActor, first, { version: 3, title: 'Old edit' })).rejects.toThrow('changed');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('acknowledges an already committed retry without a second update', async () => {
    const saved = { id: first, title: 'Saved', due_date: '2026-12-31', version: 5 };
    query.mockResolvedValueOnce({ rows: [saved] });
    await expect(tasks.updateTask(memberActor, first, {
      title: 'Saved', dueDate: '2026-12-31', version: 4,
    })).resolves.toEqual(saved);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('fetches details in a single actor-scoped query', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: first, comments: [] }] });
    expect(await tasks.getById(memberActor, first)).toEqual({ id: first, comments: [] });
    expect(query).toHaveBeenCalledTimes(1);
  });
});
