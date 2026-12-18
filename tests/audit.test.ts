import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '@/stores/useAppStore';
import { MOCK_EMPLOYEES, MOCK_TEAMS } from '@/mock/organization';
import { MOCK_TASKS } from '@/mock/tasks';
import { validateReportingHierarchy } from '@/features/organization/hierarchyValidation';
import { resolveAuthorizedReviewer } from '@/features/reviews/reviewRouting';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { canViewTask, getVisibleTasks } from '@/permissions/rbac';
import { localAsyncStorageRepository } from '@/repositories/workpulseRepository';

const storageMap = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => storageMap.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      storageMap.set(k, v);
    },
    removeItem: async (k: string) => {
      storageMap.delete(k);
    },
  },
}));

describe('Deep Audit: Team Membership, Transfer Authorization & Handover', () => {
  beforeEach(async () => {
    storageMap.clear();
    await useAppStore.getState().resetDemoData();
    useAppStore.getState().setNetworkAuthorized(true);
  });

  it('1. creates team with authorized initial members using handover override when needed', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    const res = useAppStore.getState().createTeam(
      {
        name: 'Platform Core',
        code: 'PCORE',
        description: 'Platform reliability',
        department: 'Platform',
        managerId: 'emp-mgr-1',
        leadId: 'emp-lead-1',
        memberIds: ['emp-mem-1', 'emp-mem-3'],
        color: '#5046E5',
      },
      { allowHandoverOverride: true },
    );
    expect(res.ok).toBe(true);
    expect(res.data?.memberIds).toEqual(['emp-mem-1', 'emp-mem-3']);
  });

  it('2-3-6. rejects unauthorized initial members, duplicate member IDs, and unauthorized transfer via createTeam', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);

    // Duplicate IDs
    const dupRes = useAppStore.getState().createTeam({
      name: 'Dup Team',
      code: 'DUP',
      description: 'Test',
      department: 'Platform',
      managerId: 'emp-mgr-1',
      leadId: 'emp-lead-1',
      memberIds: ['emp-mem-1', 'emp-mem-1'],
      color: '#5046E5',
    });
    expect(dupRes.ok).toBe(false);

    // Unauthorized member from Manager 2's Frontend team
    const crossMgrRes = useAppStore.getState().createTeam(
      {
        name: 'Cross Team',
        code: 'CROSS',
        description: 'Test',
        department: 'Platform',
        managerId: 'emp-mgr-1',
        leadId: 'emp-lead-1',
        memberIds: ['emp-mem-5'],
        color: '#5046E5',
      },
      { allowHandoverOverride: true },
    );
    expect(crossMgrRes.ok).toBe(false);
    // Atomicity check: no partial team created
    expect(useAppStore.getState().teams.some((t) => t.code === 'CROSS')).toBe(false);
  });

  it('4-5. rejects cross-manager transfer via transferEmployeeTeam and addMembersToTeam', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    const transferRes = useAppStore.getState().transferEmployeeTeam('emp-mem-5', 'team-devops', {
      allowHandoverOverride: true,
    });
    expect(transferRes.ok).toBe(false);

    const addRes = useAppStore.getState().addMembersToTeam('team-devops', ['emp-mem-5'], {
      allowHandoverOverride: true,
    });
    expect(addRes.ok).toBe(false);
  });

  it('7. prevents ordinary removal or transfer of Team Leads', () => {
    useAppStore.getState().loginWithDemoAccount('emp-cto-1', true);
    const removeLead = useAppStore.getState().removeMemberFromTeam('team-backend', 'emp-lead-1', {
      allowHandoverOverride: true,
    });
    expect(removeLead.ok).toBe(false);

    const transferLead = useAppStore.getState().transferEmployeeTeam('emp-lead-1', 'team-devops', {
      allowHandoverOverride: true,
    });
    expect(transferLead.ok).toBe(false);
  });

  it('8. blocks removal of employees with active responsibilities unless handover is confirmed', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    const blockedRemove = useAppStore.getState().removeMemberFromTeam('team-backend', 'emp-mem-1');
    expect(blockedRemove.ok).toBe(false);
    expect(blockedRemove.error).toContain('active task(s)');
  });

  it('9-10-19. revokes previous team visibility after transfer, preserves historical tasks, and recalculates workload', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    const backendWorkloadBefore = calculateEmployeeWorkload(
      useAppStore.getState().employees.find((e) => e.id === 'emp-mem-3')!,
      useAppStore.getState().tasks,
    );

    const res = useAppStore.getState().transferEmployeeTeam('emp-mem-3', 'team-devops', {
      allowHandoverOverride: true,
    });
    expect(res.ok).toBe(true);

    const movedEmp = useAppStore.getState().employees.find((e) => e.id === 'emp-mem-3')!;
    expect(movedEmp.teamId).toBe('team-devops');

    // Previous team's team-shared tasks (not assigned to emp-mem-3) are now hidden
    const backendSharedTask = useAppStore
      .getState()
      .tasks.find((t) => t.owningTeamId === 'team-backend' && t.visibility === 'team' && t.assigneeId !== 'emp-mem-3')!;
    expect(canViewTask(movedEmp, backendSharedTask, useAppStore.getState().employees, useAppStore.getState().teams)).toBe(false);

    // Historical tasks assigned to emp-mem-3 remain preserved
    const visibleAfter = getVisibleTasks(movedEmp, useAppStore.getState().tasks, useAppStore.getState().employees, useAppStore.getState().teams);
    expect(visibleAfter.some((t) => t.assigneeId === 'emp-mem-3')).toBe(true);

    // Workload remains accurately calculated
    const workloadAfter = calculateEmployeeWorkload(movedEmp, useAppStore.getState().tasks);
    expect(workloadAfter.activeTaskCount).toBe(backendWorkloadBefore.activeTaskCount);
  });
});

describe('Deep Audit: Hierarchy, Reviewer Routing, Reopened Progress & Numeric Validation', () => {
  beforeEach(async () => {
    storageMap.clear();
    await useAppStore.getState().resetDemoData();
    useAppStore.getState().setNetworkAuthorized(true);
  });

  it('11-12. validates direct reporting hierarchy and rejects circular reporting', () => {
    const valid = validateReportingHierarchy(MOCK_EMPLOYEES);
    expect(valid.valid).toBe(true);

    const circular = MOCK_EMPLOYEES.map((e) =>
      e.id === 'emp-mgr-1' ? { ...e, managerId: 'emp-lead-1' } : e,
    );
    const invalid = validateReportingHierarchy(circular);
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.some((err) => err.includes('Invalid role hierarchy') || err.includes('Circular'))).toBe(true);
  });

  it('13-14-15. resolves authorized reviewers across roles, prevents self-review, and handles missing reviewers', () => {
    // Member task -> Team Lead
    const memTask = MOCK_TASKS.find((t) => t.id === 'task-ob-mem-1')!;
    const memRes = resolveAuthorizedReviewer(memTask, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(memRes.reviewer?.id).toBe('emp-lead-1');

    // Team Lead task -> Manager
    const leadTask = MOCK_TASKS.find((t) => t.id === 'task-ob-lead-be')!;
    const leadRes = resolveAuthorizedReviewer(leadTask, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(leadRes.reviewer?.id).toBe('emp-mgr-1');

    // Manager task -> CTO (never self-review)
    const mgrTask = MOCK_TASKS.find((t) => t.id === 'task-ob-parent')!;
    const mgrRes = resolveAuthorizedReviewer(mgrTask, MOCK_EMPLOYEES, MOCK_TEAMS);
    expect(mgrRes.reviewer?.role).toBe('cto');
    expect(mgrRes.reviewer?.id).not.toBe(mgrTask.assigneeId);

    // Missing reviewer when no CTO/superior is active
    const noReviewers = MOCK_EMPLOYEES.map((e) =>
      e.role === 'cto' || e.role === 'manager' || e.role === 'team_lead' ? { ...e, isActive: false } : e,
    );
    const missing = resolveAuthorizedReviewer(memTask, noReviewers, MOCK_TEAMS);
    expect(missing.reviewer).toBeNull();
    expect(missing.reason).toBeTruthy();
  });

  it('16. preserves reopening history without arbitrary 75% progress', () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    // task-ob-mgr-arch has 2/2 completed checklist items (99% cap) or revisedProgress override
    const reopened = useAppStore.getState().transitionTaskStatus('task-ob-mgr-arch', 'in_progress', {
      reason: 'Update ADR appendix',
      revisedProgress: 40,
    });
    expect(reopened.ok).toBe(true);
    expect(reopened.data?.progress).toBe(40);
    expect(reopened.data?.activityHistory[0]?.detail).toContain('Previously completed');
  });

  it('17. rejects NaN and Infinity effort values in createTask, updateTask, and addWorkLog', async () => {
    useAppStore.getState().loginWithDemoAccount('emp-mgr-1', true);
    expect(
      useAppStore.getState().createTask({
        title: 'Bad Est',
        description: 'NaN check',
        projectId: 'proj-orderbridge',
        category: 'individual',
        owningTeamId: 'team-backend',
        ownerId: 'emp-mgr-1',
        assigneeId: 'emp-mgr-1',
        priority: 'low',
        startDate: '2026-12-14',
        dueDate: '2026-12-16',
        estimatedHours: Number.NaN,
        requiresReview: false,
        visibility: 'private',
      }).ok,
    ).toBe(false);

    expect((await useAppStore.getState().updateTask('task-ob-parent', { estimatedHours: Infinity })).ok).toBe(false);
    expect(useAppStore.getState().addWorkLog('task-ob-parent', Infinity, 'Invalid').ok).toBe(false);
    expect((await useAppStore.getState().updateTask('task-ob-parent', { progress: 150 })).ok).toBe(false);
  });

  it('18. validates task reassignment permissions, inactive rejection, and dual notifications', () => {
    useAppStore.getState().loginWithDemoAccount('emp-lead-1', true);
    const crossReassign = useAppStore.getState().reassignTask('task-ob-mem-1', 'emp-mem-5');
    expect(crossReassign.ok).toBe(false);

    const validReassign = useAppStore.getState().reassignTask('task-ob-mem-1', 'emp-mem-3');
    expect(validReassign.ok).toBe(true);
    expect(useAppStore.getState().notifications.some((n) => n.recipientId === 'emp-mem-3' && n.category === 'reassignment')).toBe(true);
    expect(useAppStore.getState().notifications.some((n) => n.recipientId === 'emp-mem-1' && n.category === 'reassignment')).toBe(true);
  });

  it('20-21-22. restores consistent persisted state after restart and enforces intranet restrictions', async () => {
    useAppStore.getState().loginWithDemoAccount('emp-cto-1', true);
    const created = useAppStore.getState().createTask({
      title: 'Persisted Initiative',
      description: 'Verify AsyncStorage roundtrip',
      projectId: 'proj-orderbridge',
      category: 'individual',
      owningTeamId: null,
      ownerId: 'emp-cto-1',
      assigneeId: 'emp-cto-1',
      priority: 'high',
      startDate: '2026-12-14',
      dueDate: '2026-12-20',
      estimatedHours: 6,
      requiresReview: false,
      visibility: 'company',
    });
    expect(created.ok).toBe(true);
    await useAppStore.getState().persist();

    const loaded = await localAsyncStorageRepository.loadState();
    expect(loaded?.tasks.some((t) => t.id === created.data!.id)).toBe(true);

    // Intranet restriction blocks mutations
    useAppStore.getState().setNetworkAuthorized(false);
    expect((await useAppStore.getState().updateTask(created.data!.id, { title: 'Blocked' })).ok).toBe(false);
  });
});
