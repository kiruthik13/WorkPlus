import * as apiClient from '@/services/api/apiClient';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canAssignToEmployee,
  canEditTask,
  canReviewTask,
  canViewEmployee,
  canViewTask,
  canViewTeam,
  getDependencyDisplayInfo,
  getVisibleTasks,
} from '@/permissions/rbac';
import { MOCK_EMPLOYEES, MOCK_TEAMS } from '@/mock/organization';
import { MOCK_TASKS } from '@/mock/tasks';
import { validateTransition } from '@/features/tasks/lifecycle';
import { calculateDeadlineRisk, wouldCreateCircularDependency } from '@/features/tasks/dependencies';
import {
  calculateEmployeeWorkload,
  recommendEmployeesForTask,
  simulateTaskAssignment,
} from '@/features/workload/workloadEngine';
import { completionTrend, computeAnalyticsSnapshot, getCountableTasks } from '@/features/analytics/analyticsEngine';
import { groupTasksByActionability, sortTasksByActionUrgency } from '@/features/tasks/taskGrouping';
import { formatDurationHours, formatHumanDate } from '@/utils/formatters';
import { resolveBreakpointTier } from '@/hooks/responsiveBreakpoints';
import { useAppStore } from '@/stores/useAppStore';

// Mock AsyncStorage for Node Vitest environment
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

const emp = (id: string) => MOCK_EMPLOYEES.find((e) => e.id === id)!;
const team = (id: string) => MOCK_TEAMS.find((t) => t.id === id)!;
const task = (id: string) => MOCK_TASKS.find((t) => t.id === id)!;

describe('Completion history', () => {
  const now = new Date(2026, 11, 18, 12);
  const closed = { ...MOCK_TASKS[0], id: 'closed', parentTaskId: null, isArchived: false,
    status: 'completed' as const, completedAt: '2026-12-18T09:00:00' };

  it('counts dated leaf completions only and ignores future dates', () => {
    const { data } = completionTrend([
      closed,
      { ...closed, id: 'child', parentTaskId: closed.id },
      { ...closed, id: 'unknown', completedAt: undefined },
      { ...closed, id: 'later', completedAt: '2026-12-18T14:00:00' },
      { ...closed, id: 'old', isArchived: true },
    ], 'daily', now);
    expect(data).toEqual([0, 0, 0, 0, 0, 0, 1]);
  });

  it('starts weeks on Monday and groups months independently', () => {
    const tasks = [closed, { ...closed, id: 'sun', completedAt: '2026-12-13' }];
    expect(completionTrend(tasks, 'weekly', now).data.slice(-2)).toEqual([1, 1]);
    expect(completionTrend(tasks, 'monthly', now).data.slice(-2)).toEqual([0, 2]);
  });
});

describe('WorkPulse RBAC & Team-Level Isolation', () => {
  it('enforces Team A vs Team B isolation for Team Leads and Members', () => {
    const leadBackend = emp('emp-lead-1');
    const memberBackend = emp('emp-mem-1');
    const memberFrontend = emp('emp-mem-5');
    const frontendTeam = team('team-frontend');
    const backendTask = task('task-ob-mem-1');
    const frontendTask = task('task-ob-mem-5');

    expect(canViewTeam(leadBackend, frontendTeam)).toBe(false);
    expect(canViewEmployee(memberBackend, memberFrontend, MOCK_EMPLOYEES, MOCK_TEAMS)).toBe(false);
    expect(canViewTask(memberBackend, frontendTask, MOCK_EMPLOYEES, MOCK_TEAMS)).toBe(false);
    expect(canViewTask(memberFrontend, backendTask, MOCK_EMPLOYEES, MOCK_TEAMS)).toBe(false);
  });

  it('masks cross-team dependency details for unauthorized members', () => {
    const memberFrontend = emp('emp-mem-5');
    const backendDepTask = task('task-ob-mem-1');
    const info = getDependencyDisplayInfo(memberFrontend, backendDepTask, MOCK_EMPLOYEES, MOCK_TEAMS);

    expect(info.visible).toBe(false);
    expect(info.title).toBe('External Team Dependency');
    expect(info.assigneeName).toBeUndefined();
  });

  it('grants Managers company-wide read access but restricts writes to managed teams', () => {
    const mgr1 = emp('emp-mgr-1'); // Manages Backend & DevOps
    const frontendTask = task('task-ob-mem-5'); // Frontend Engineering
    const backendTask = task('task-ob-mem-1'); // Backend Engineering

    expect(canViewTask(mgr1, frontendTask, MOCK_EMPLOYEES, MOCK_TEAMS)).toBe(true);
    expect(canEditTask(mgr1, frontendTask, MOCK_EMPLOYEES, MOCK_TEAMS)).toBe(false);
    expect(canEditTask(mgr1, backendTask, MOCK_EMPLOYEES, MOCK_TEAMS)).toBe(true);
  });

  it('prevents cross-team task assignment by Team Leads and Members', () => {
    const leadBackend = emp('emp-lead-1');
    const memberBackend = emp('emp-mem-1');
    const memberFrontend = emp('emp-mem-5');

    expect(canAssignToEmployee(leadBackend, memberFrontend, MOCK_TEAMS)).toBe(false);
    expect(canAssignToEmployee(memberBackend, memberFrontend, MOCK_TEAMS)).toBe(false);
    expect(canAssignToEmployee(memberBackend, memberBackend, MOCK_TEAMS)).toBe(true);
  });
});

describe('Task Lifecycle, Reviews & Parent Completion Rules', () => {
  it('prevents self-approval of review-required tasks', () => {
    const memberA = emp('emp-mem-1');
    const reviewTask = task('task-ob-mem-1'); // assigned to emp-mem-1, status in_review

    expect(canReviewTask(memberA, reviewTask, MOCK_EMPLOYEES, MOCK_TEAMS)).toBe(false);
    const res = validateTransition(memberA, reviewTask, 'completed', MOCK_TASKS, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Self-approval');
  });

  it('allows authorized Team Lead to approve or reject with feedback', () => {
    const leadA = emp('emp-lead-1');
    const reviewTask = task('task-ob-mem-1');

    const approveRes = validateTransition(leadA, reviewTask, 'completed', MOCK_TASKS, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(approveRes.valid).toBe(true);

    const rejectWithoutFeedback = validateTransition(
      leadA,
      reviewTask,
      'rework_required',
      MOCK_TASKS,
      MOCK_EMPLOYEES,
      MOCK_TEAMS,
    );
    expect(rejectWithoutFeedback.valid).toBe(false);

    const rejectWithFeedback = validateTransition(
      leadA,
      reviewTask,
      'rework_required',
      MOCK_TASKS,
      MOCK_EMPLOYEES,
      MOCK_TEAMS,
      { feedback: 'Add edge case test for lock timeout.' },
    );
    expect(rejectWithFeedback.valid).toBe(true);
  });

  it('requires blocker reason and reopen reason', () => {
    const memberB = emp('emp-mem-5');
    const activeTask = task('task-ob-mem-5');

    const blockNoReason = validateTransition(memberB, activeTask, 'blocked', MOCK_TASKS, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(blockNoReason.valid).toBe(false);

    const blockWithReason = validateTransition(
      memberB,
      activeTask,
      'blocked',
      MOCK_TASKS,
      MOCK_EMPLOYEES,
      MOCK_TEAMS,
      { reason: 'Waiting on API contract' },
    );
    expect(blockWithReason.valid).toBe(true);

    const mgr1 = emp('emp-mgr-1');
    const completedTask = task('task-ob-mgr-arch');
    const reopenNoReason = validateTransition(mgr1, completedTask, 'in_progress', MOCK_TASKS, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(reopenNoReason.valid).toBe(false);
  });

  it('prevents parent task completion while subtasks remain incomplete', () => {
    const mgr1 = emp('emp-mgr-1');
    const parentTask = task('task-ob-parent');
    const res = validateTransition(mgr1, parentTask, 'in_review', MOCK_TASKS, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('subtask');
  });
});

describe('Workload, Recommendations, Dependencies & Analytics', () => {
  it('detects self and circular dependencies', () => {
    const selfCheck = wouldCreateCircularDependency('task-ob-mem-1', 'task-ob-mem-1', MOCK_TASKS);
    expect(selfCheck.hasCycle).toBe(true);

    // task-ob-lead-be depends on task-ob-mgr-arch; making task-ob-mgr-arch depend on task-ob-lead-be creates a cycle
    const cycleCheck = wouldCreateCircularDependency('task-ob-mgr-arch', 'task-ob-lead-be', MOCK_TASKS);
    expect(cycleCheck.hasCycle).toBe(true);
  });

  it('flags missing estimates as insufficient_info in deadline risk', () => {
    const missingEstTask = task('task-missing-est');
    const assignee = emp(missingEstTask.assigneeId);
    const risk = calculateDeadlineRisk(missingEstTask, assignee, 10, MOCK_TASKS);
    expect(risk.level).toBe('insufficient_info');
  });

  it('simulates capacity impact and generates rule-based recommendations', () => {
    const memberA = emp('emp-mem-1');
    const w = calculateEmployeeWorkload(memberA, MOCK_TASKS);
    const sim = simulateTaskAssignment(memberA, 60, MOCK_TASKS);

    expect(w.availableCapacityHours).toBe(40);
    expect(sim.wouldExceedCapacity).toBe(true);
    expect(sim.warningMessage).toBeTruthy();

    const recs = recommendEmployeesForTask(
      { requiredSkills: ['NestJS', 'PostgreSQL'], estimatedHours: 8, dueDate: '2026-12-20' },
      MOCK_EMPLOYEES.filter((e) => e.teamId === 'team-backend'),
      MOCK_TASKS,
    );
    expect(recs.length).toBeGreaterThan(0);
    expect(recs[0].matchScore).toBeGreaterThan(0);
  });

  it('avoids double-counting parent tasks in analytics totals', () => {
    const countable = getCountableTasks(MOCK_TASKS);
    const parentIds = new Set(MOCK_TASKS.filter((t) => t.parentTaskId).map((t) => t.parentTaskId!));
    expect(countable.some((t) => parentIds.has(t.id))).toBe(false);

    const snapshot = computeAnalyticsSnapshot(MOCK_TASKS, MOCK_EMPLOYEES);
    expect(snapshot.totalTasks).toBe(countable.length);
  });
});

describe('Store Persistence, Account Switching & End-to-End Delegation Flow', () => {
  beforeEach(async () => {
    await useAppStore.getState().resetDemoData();
  });

  it('supports individual task creation for all roles and clean account switching', () => {
    const store = useAppStore.getState();

    // Sign in as Member A and create individual task
    store.loginWithDemoAccount('emp-mem-1', true);
    const res = useAppStore.getState().createTask({
      title: 'Member A Individual Spike',
      description: 'Investigate connection pool timeout',
      projectId: 'proj-api',
      category: 'individual',
      owningTeamId: 'team-backend',
      ownerId: 'emp-mem-1',
      assigneeId: 'emp-mem-1',
      priority: 'medium',
      startDate: '2026-12-14',
      dueDate: '2026-12-16',
      estimatedHours: 4,
      requiresReview: false,
      visibility: 'private',
    });
    expect(res.ok).toBe(true);

    // Switch to Member B (Frontend) -> cannot see Member A's private task
    useAppStore.getState().loginWithDemoAccount('emp-mem-5', true);
    const memberB = useAppStore.getState().employees.find((e) => e.id === 'emp-mem-5')!;
    const visibleToB = getVisibleTasks(
      memberB,
      useAppStore.getState().tasks,
      useAppStore.getState().employees,
      useAppStore.getState().teams,
    );
    expect(visibleToB.some((t) => t.id === res.data!.id)).toBe(false);
  });

  it('executes full CTO -> Manager -> Lead -> Member -> Review -> CTO flow', () => {
    // 1. CTO creates task for Manager 1
    useAppStore.getState().loginWithDemoAccount('emp-cto-1', true);
    const ctoTask = useAppStore.getState().createTask({
      title: 'Q1 Platform Resilience',
      description: 'Deliver multi-AZ failover',
      projectId: 'proj-orderbridge',
      category: 'parent',
      owningTeamId: 'team-backend',
      ownerId: 'emp-mgr-1',
      assigneeId: 'emp-mgr-1',
      priority: 'critical',
      startDate: '2026-12-14',
      dueDate: '2026-12-24',
      estimatedHours: 20,
      requiresReview: true,
      visibility: 'company',
    });
    expect(ctoTask.ok).toBe(true);

    // 2. Manager 1 delegates subtask to Team Lead A
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    const leadSub = useAppStore.getState().createTask({
      title: 'Backend Failover Handler',
      description: 'Implement failover retry',
      projectId: 'proj-orderbridge',
      category: 'subtask',
      owningTeamId: 'team-backend',
      ownerId: 'emp-lead-1',
      assigneeId: 'emp-lead-1',
      parentTaskId: ctoTask.data!.id,
      priority: 'high',
      startDate: '2026-12-14',
      dueDate: '2026-12-20',
      estimatedHours: 8,
      requiresReview: true,
      visibility: 'team',
    });
    expect(leadSub.ok).toBe(true);

    // 3. Team Lead A assigns subtask to Member A
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const memSub = useAppStore.getState().createTask({
      title: 'Write Failover Unit Tests',
      description: 'Cover timeout and reconnect scenarios',
      projectId: 'proj-orderbridge',
      category: 'subtask',
      owningTeamId: 'team-backend',
      ownerId: 'emp-mem-1',
      assigneeId: 'emp-mem-1',
      parentTaskId: leadSub.data!.id,
      priority: 'high',
      startDate: '2026-12-14',
      dueDate: '2026-12-18',
      estimatedHours: 4,
      requiresReview: true,
      visibility: 'team',
    });
    expect(memSub.ok).toBe(true);

    // 4. Member A starts and submits for review
    useAppStore.getState().loginWithDemoAccount('emp-mem-1', true);
    expect(useAppStore.getState().transitionTaskStatus(memSub.data!.id, 'in_progress').ok).toBe(true);
    expect(useAppStore.getState().transitionTaskStatus(memSub.data!.id, 'in_review').ok).toBe(true);

    // 5. Team Lead A approves Member A's submission
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const approved = useAppStore.getState().transitionTaskStatus(memSub.data!.id, 'completed', {
      feedback: 'LGTM',
    });
    expect(approved.ok).toBe(true);
    expect(approved.data?.status).toBe('completed');
  });
});

describe('Metric Definitions & Responsive Breakpoints', () => {
  it('separates completionRate from onTimeCompletionRate and deduplicates attentionTasksCount', () => {
    const snapshot = computeAnalyticsSnapshot(MOCK_TASKS, MOCK_EMPLOYEES);
    const expectedCompletionRate = Math.round((snapshot.completedTasks / snapshot.totalTasks) * 1000) / 10;
    expect(snapshot.completionRate).toBe(expectedCompletionRate);
    expect(snapshot.onTimeCompletedCount).toBeLessThanOrEqual(snapshot.completedTasks);
    // Distinct attention count must never exceed blocked + overdue, and is >= max(blocked, overdue)
    expect(snapshot.attentionTasksCount).toBeLessThanOrEqual(snapshot.blockedTasks + snapshot.overdueTasks);
    expect(snapshot.attentionTasksCount).toBeGreaterThanOrEqual(Math.max(snapshot.blockedTasks, snapshot.overdueTasks));
  });

  it('resolves mobile, tablet, and desktop breakpoints accurately', () => {
    expect(resolveBreakpointTier(360)).toBe('mobile');
    expect(resolveBreakpointTier(390)).toBe('mobile');
    expect(resolveBreakpointTier(768)).toBe('tablet');
    expect(resolveBreakpointTier(1280)).toBe('desktop');
    expect(resolveBreakpointTier(1440)).toBe('desktop');
  });
});

describe('Recurring Tasks, Attachments, Mentions & Deadline Preservation', () => {
  beforeEach(async () => {
    await useAppStore.getState().resetDemoData();
    useAppStore.getState().setNetworkAuthorized(true);
  });

  it('auto-schedules the next occurrence when a recurring task is completed', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mem-1', true);
    const created = useAppStore.getState().createTask({
      title: 'Weekly DB Index Health Check',
      description: 'Inspect slow query logs',
      projectId: 'proj-api',
      category: 'recurring',
      owningTeamId: 'team-backend',
      ownerId: 'emp-mem-1',
      assigneeId: 'emp-mem-1',
      priority: 'medium',
      startDate: '2026-12-14',
      dueDate: '2026-12-15',
      estimatedHours: 2,
      requiresReview: false,
      visibility: 'team',
      isRecurring: true,
      recurrenceRule: 'weekly',
    });
    expect(created.ok).toBe(true);
    const countBefore = useAppStore.getState().tasks.length;

    expect(useAppStore.getState().transitionTaskStatus(created.data!.id, 'in_progress').ok).toBe(true);
    expect(useAppStore.getState().transitionTaskStatus(created.data!.id, 'completed').ok).toBe(true);

    const tasksAfter = useAppStore.getState().tasks;
    expect(tasksAfter.length).toBe(countBefore + 1);
    const nextOcc = tasksAfter[0];
    expect(nextOcc.title).toBe('Weekly DB Index Health Check');
    expect(nextOcc.status).toBe('todo');
    expect(nextOcc.dueDate).toBe('2026-12-22');
  });

  it('rejects blank titles and impossible dates before saving', async () => {
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const { updateTask } = useAppStore.getState();
    expect((await updateTask('task-ob-mem-1', { title: '   ' })).error).toMatch(/title/);
    expect((await updateTask('task-ob-mem-1', { dueDate: '2027-02-29' })).error).toMatch(/date/);
  });

  it('updates only the edited row and keeps relationships without a workspace reload', async () => {
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const state = useAppStore.getState();
    const item = state.tasks.find(t => t.id === 'task-ob-mem-1')!;
    const other = state.tasks.find(t => t.id !== item.id)!;
    const request = vi.spyOn(apiClient, 'apiRequest').mockResolvedValue({
      id: item.id, version: (item.version ?? 0) + 1, title: 'Revised design',
      description: item.description, due_date: item.dueDate, priority: item.priority,
      estimated_minutes: 60, progress_percent: 35, updated_at: item.updatedAt,
    });
    vi.stubEnv('EXPO_PUBLIC_USE_BACKEND_API', 'true');
    try {
      const result = await state.updateTask(item.id, { title: 'Revised design' });
      expect(request).toHaveBeenCalledTimes(1);
      expect(result.data?.title).toBe('Revised design');
      expect(result.data?.attachments).toBe(item.attachments);
      expect(useAppStore.getState().tasks.find(t => t.id === other.id)).toBe(other);
    } finally {
      request.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('distinguishes a rejected task edit from a saved edit with a failed refresh', async () => {
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const { updateTask } = useAppStore.getState();
    const patch = { title: 'Updated title' };
    const request = vi.spyOn(apiClient, 'apiRequest')
      .mockRejectedValueOnce(new Error('Save rejected'))
      .mockResolvedValueOnce({})
      .mockRejectedValue(new Error('Refresh failed'));
    vi.stubEnv('EXPO_PUBLIC_USE_BACKEND_API', 'true');
    try {
      expect(await updateTask('task-ob-mem-1', patch)).toEqual({ ok: false, error: 'Save rejected' });
      expect(request).toHaveBeenCalledTimes(1);
      expect(await updateTask('task-ob-mem-1', patch)).toMatchObject({
        ok: true, warning: expect.stringContaining('Changes saved'),
      });
    } finally {
      request.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it('preserves originalDueDate when dueDate is revised via updateTask', async () => {
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const updated = await useAppStore.getState().updateTask('task-ob-mem-1', { dueDate: '2026-12-28' });
    expect(updated.ok).toBe(true);
    expect(updated.data?.dueDate).toBe('2026-12-28');
    expect(updated.data?.originalDueDate).not.toBe('2026-12-28');
  });

  it('parses @mentions in comments and generates mention notifications, plus supports attachments', () => {
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const cmtRes = useAppStore.getState().addTaskComment('task-ob-mem-1', 'Please check @Aiden Brooks on the lock lease');
    expect(cmtRes.ok).toBe(true);
    const lastComment = cmtRes.data!.comments[cmtRes.data!.comments.length - 1];
    expect(lastComment.mentions).toContain('emp-mem-1');
    expect(useAppStore.getState().notifications.some((n) => n.recipientId === 'emp-mem-1' && n.category === 'mention')).toBe(true);

    const attRes = useAppStore.getState().addAttachment('task-ob-mem-1', {
      name: 'LoadTest_Report.pdf',
      sizeLabel: '420 KB',
      type: 'document',
    });
    expect(attRes.ok).toBe(true);
    expect(attRes.data!.attachments.some((a) => a.name === 'LoadTest_Report.pdf')).toBe(true);
  });

  it('orders actionable tasks before completed tasks and formats human durations/dates', () => {
    const sorted = sortTasksByActionUrgency(MOCK_TASKS);
    const firstCompletedIdx = sorted.findIndex((t) => t.status === 'completed');
    const lastActiveIdx = sorted.findLastIndex((t) => t.status !== 'completed' && t.status !== 'cancelled');
    expect(firstCompletedIdx).toBeGreaterThan(lastActiveIdx);

    const grouped = groupTasksByActionability(MOCK_TASKS);
    expect(grouped.completed.every((t) => t.status === 'completed' || t.status === 'cancelled')).toBe(true);

    expect(formatDurationHours(2.06)).toBe('2h 4m');
    expect(formatDurationHours(0.75)).toBe('45m');
    expect(formatHumanDate('2026-12-28', new Date('2026-12-14T10:00:00Z'))).toBe('28 Dec');
  });

  it('supports creating a team with members, adding/removing members, and blocking cross-manager transfer', () => {
    // Manager 1 creates a new team and assigns Backend members (with handover confirmation)
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    const createdTeam = useAppStore.getState().createTeam(
      {
        name: 'Core Platform',
        code: 'CORE',
        description: 'Core platform services',
        department: 'Platform',
        managerId: 'emp-mgr-1',
        leadId: 'emp-lead-1',
        memberIds: ['emp-mem-1', 'emp-mem-2'],
        color: '#5046E5',
      },
      { allowHandoverOverride: true },
    );
    expect(createdTeam.ok).toBe(true);
    expect(createdTeam.data?.memberIds).toEqual(['emp-mem-1', 'emp-mem-2']);
    expect(useAppStore.getState().employees.find((e) => e.id === 'emp-mem-1')?.teamId).toBe(createdTeam.data!.id);

    // Manager 1 can add another managed member (emp-mem-3 from Backend)
    const addRes = useAppStore.getState().addMembersToTeam(createdTeam.data!.id, ['emp-mem-3'], {
      allowHandoverOverride: true,
    });
    expect(addRes.ok).toBe(true);
    expect(useAppStore.getState().teams.find((t) => t.id === createdTeam.data!.id)?.memberIds).toContain('emp-mem-3');

    // Manager 1 CANNOT steal emp-mem-5 from Manager 2's Frontend team
    const stealRes = useAppStore.getState().addMembersToTeam(createdTeam.data!.id, ['emp-mem-5'], {
      allowHandoverOverride: true,
    });
    expect(stealRes.ok).toBe(false);

    const crossTransfer = useAppStore.getState().transferEmployeeTeam('emp-mem-5', createdTeam.data!.id, {
      allowHandoverOverride: true,
    });
    expect(crossTransfer.ok).toBe(false);

    // Manager 1 can remove a member from the team
    const removeRes = useAppStore.getState().removeMemberFromTeam(createdTeam.data!.id, 'emp-mem-3', {
      allowHandoverOverride: true,
    });
    expect(removeRes.ok).toBe(true);
    expect(useAppStore.getState().employees.find((e) => e.id === 'emp-mem-3')?.teamId).toBeNull();
  });

  it('resets progress on reopen and rejects non-positive estimatedHours', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    const invalidEst = useAppStore.getState().createTask({
      title: 'Zero Estimate Task',
      description: 'Should fail estimate validation',
      projectId: 'proj-orderbridge',
      category: 'individual',
      owningTeamId: 'team-backend',
      ownerId: 'emp-mgr-1',
      assigneeId: 'emp-mgr-1',
      priority: 'low',
      startDate: '2026-12-14',
      dueDate: '2026-12-16',
      estimatedHours: 0,
      requiresReview: false,
      visibility: 'private',
    });
    expect(invalidEst.ok).toBe(false);

    const reopened = useAppStore.getState().transitionTaskStatus('task-ob-mgr-arch', 'in_progress', {
      reason: 'Need follow-up ADR update',
    });
    expect(reopened.ok).toBe(true);
    expect(reopened.data?.progress).toBe(99);
  });
});
