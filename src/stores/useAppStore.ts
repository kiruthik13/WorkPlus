import { create } from 'zustand';
import {
  AppNotification,
  Employee,
  Project,
  StrategicApproval,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  TaskVisibility,
  Team,
  WeeklyReportDraft,
} from '@/types/domain';
import { apiRequest, isBackendApiEnabled } from '@/services/api/apiClient';
import { clearAllProtectedCaches, workpulseQueryClient } from '@/services/api/queryClient';
import { mergeTaskEdit, reconcileWorkspace, WorkspaceSync } from '@/services/api/backendSync';
import { dispatchBackendWrite, mapTransitionBody, Edit, PendingTaskEdits } from '@/services/api/backendWrites';
import { BackendAuthenticatedActor, logoutBackendSession } from '@/services/api/authApi';
import { ThemeMode } from '@/theme/tokens';
import {
  DEMO_ACCOUNT_PRESETS,
  MOCK_EMPLOYEES,
  MOCK_PROJECTS,
  MOCK_STRATEGIC_APPROVALS,
  MOCK_TEAMS,
} from '@/mock/organization';
import { MOCK_TASKS } from '@/mock/tasks';
import { MOCK_NOTIFICATIONS } from '@/mock/notifications';
import { localAsyncStorageRepository, PersistedAppData } from '@/repositories/workpulseRepository';
import {
  canAssignToEmployee,
  canApproveStrategic,
  canEditTask,
  canViewEmployee,
  canViewTask,
} from '@/permissions/rbac';
import { applyTaskTransition, TransitionContext, validateTransition } from '@/features/tasks/lifecycle';
import { wouldCreateCircularDependency } from '@/features/tasks/dependencies';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { resolveAuthorizedReviewer } from '@/features/reviews/reviewRouting';
import { isValidPositiveHours, isValidProgress } from '@/features/organization/hierarchyValidation';
import {
  executeAddMembersToTeam,
  executeCreateTeam,
  executeRemoveMemberFromTeam,
  executeTransferEmployeeTeam,
} from '@/features/organization/membershipService';
import { addDays, addMonths, format, isBefore, isMatch, parseISO } from 'date-fns';

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface ActiveTimerState {
  taskId: string;
  startedAtMs: number | null;
  accumulatedSeconds: number;
  isRunning: boolean;
}

export interface CreateTaskInput {
  title: string;
  description: string;
  projectId: string;
  category: TaskCategory;
  owningTeamId: string | null;
  ownerId: string;
  assigneeId: string;
  collaboratorIds?: string[];
  parentTaskId?: string | null;
  priority: TaskPriority;
  startDate: string;
  dueDate: string;
  estimatedHours: number | null;
  acceptanceCriteria?: string[];
  checklistTitles?: string[];
  tags?: string[];
  dependencyIds?: string[];
  requiresReview: boolean;
  visibility: TaskVisibility;
  isRecurring?: boolean;
  recurrenceRule?: 'daily' | 'weekly' | 'biweekly' | 'monthly';
  status?: 'draft' | 'todo';
  initialAttachments?: {
    name: string;
    sizeLabel: string;
    type: 'document' | 'image' | 'archive' | 'link';
    description?: string;
    previewUri?: string;
    contentType?: string;
    contentBase64?: string;
  }[];
}

interface AppState {
  hydrated: boolean;
  activeUserId: string | null;
  rememberMe: boolean;
  themePreference: 'system' | ThemeMode;
  employees: Employee[];
  teams: Team[];
  projects: Project[];
  tasks: Task[];
  notifications: AppNotification[];
  strategicApprovals: StrategicApproval[];
  weeklyReports: WeeklyReportDraft[];
  activeTimer: ActiveTimerState | null;
  persistenceWarning: string | null;
  networkAuthorized: boolean;
  editConflicts: Edit[];
  discardEdit: (id: string) => Promise<void>;

  // Lifecycle
  hydrate: () => Promise<void>;
  persist: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  setNetworkAuthorized: (authorized: boolean) => void;
  reconcileTimerOnDisconnect: () => void;

  // Auth
  loginWithDemoAccount: (employeeId: string, rememberMe?: boolean) => ActionResult<Employee>;
  loginWithCredentials: (email: string, password: string, rememberMe?: boolean) => ActionResult<Employee>;
  logout: () => void;
  setBackendAuthenticatedActor: (actor: BackendAuthenticatedActor, remember: boolean) => void;
  hydrateFromBackend: (afterWrite?: boolean) => Promise<void>;
  setThemePreference: (pref: 'system' | ThemeMode) => void;

  // Tasks
  createTask: (input: CreateTaskInput) => ActionResult<Task>;
  updateTask: (taskId: string, patch: Partial<Pick<Task, 'title' | 'description' | 'priority' | 'dueDate' | 'estimatedHours' | 'progress' | 'visibility' | 'tags'>>, baseVersion?: number) => Promise<ActionResult<Task> & { warning?: string }>;
  transitionTaskStatus: (taskId: string, nextStatus: TaskStatus, context?: TransitionContext) => ActionResult<Task>;
  reassignTask: (taskId: string, newAssigneeId: string) => ActionResult<Task>;
  toggleChecklistItem: (taskId: string, itemId: string) => ActionResult<Task>;
  addWorkLog: (taskId: string, hours: number, note: string) => ActionResult<Task>;
  addTaskComment: (taskId: string, body: string) => ActionResult<Task>;
  addAttachment: (taskId: string, input: { name: string; sizeLabel: string; type: 'document' | 'image' | 'archive' | 'link'; description?: string; previewUri?: string }) => ActionResult<Task>;
  removeAttachment: (taskId: string, attachmentId: string) => ActionResult<Task>;
  archiveTask: (taskId: string) => ActionResult<void>;

  // Timer
  startTimer: (taskId: string) => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  stopAndLogTimer: (note?: string) => ActionResult<void>;

  // Organization & Approvals
  createTeam: (
    input: {
      name: string;
      code: string;
      description: string;
      department: string;
      managerId: string;
      leadId: string;
      memberIds?: string[];
      color: string;
    },
    options?: { allowHandoverOverride?: boolean },
  ) => ActionResult<Team>;
  addMembersToTeam: (
    teamId: string,
    employeeIds: string[],
    options?: { allowHandoverOverride?: boolean },
  ) => ActionResult<void>;
  removeMemberFromTeam: (
    teamId: string,
    employeeId: string,
    options?: { allowHandoverOverride?: boolean },
  ) => ActionResult<void>;
  transferEmployeeTeam: (
    employeeId: string,
    newTeamId: string,
    options?: { allowHandoverOverride?: boolean },
  ) => ActionResult<void>;
  decideStrategicApproval: (approvalId: string, decision: 'approved' | 'rejected') => ActionResult<void>;

  // Notifications
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;

  // Reports
  saveWeeklyReport: (summaryText: string, completedTaskIds: string[], hoursLogged: number, submit: boolean) => ActionResult<WeeklyReportDraft>;
}

function buildInitialData(): Omit<PersistedAppData, 'version'> {
  if (isBackendApiEnabled()) {
    return {
      activeUserId: null,
      rememberMe: true,
      themePreference: 'light',
      employees: [],
      teams: [],
      projects: [],
      tasks: [],
      notifications: [],
      strategicApprovals: [],
      weeklyReports: [],
    };
  }
  return {
    activeUserId: null,
    rememberMe: true,
    themePreference: 'light',
    employees: MOCK_EMPLOYEES,
    teams: MOCK_TEAMS,
    projects: MOCK_PROJECTS,
    tasks: MOCK_TASKS,
    notifications: MOCK_NOTIFICATIONS,
    strategicApprovals: MOCK_STRATEGIC_APPROVALS,
    weeklyReports: [],
  };
}

function createNotification(
  partial: Omit<AppNotification, 'id' | 'createdAt' | 'isRead'>,
): AppNotification {
  return {
    ...partial,
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
}

let workspace = new WorkspaceSync();

function resetWorkspace(queue?: PendingTaskEdits) {
  workspace.stop();
  workspace = new WorkspaceSync(queue);
  clearAllProtectedCaches();
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  ...buildInitialData(),
  activeTimer: null,
  persistenceWarning: null,
  networkAuthorized: !isBackendApiEnabled(),
  editConflicts: [],
  discardEdit: async id => {
    const session = workspace;
    try {
      await session.queue?.discard(id);
      if (session === workspace) set({ editConflicts: session.queue?.conflicts ?? [] });
    } catch {
      set({ persistenceWarning: 'Unable to remove the local draft.' });
    }
  },

  hydrate: async () => {
    if (isBackendApiEnabled()) {
      set({ hydrated: true });
      return;
    }
    const loaded = await localAsyncStorageRepository.loadState();
    if (loaded) {
      set({
        hydrated: true,
        activeUserId: loaded.rememberMe ? loaded.activeUserId : null,
        rememberMe: loaded.rememberMe,
        themePreference: loaded.themePreference ?? 'light',
        employees: loaded.employees,
        teams: loaded.teams,
        projects: loaded.projects,
        tasks: loaded.tasks,
        notifications: loaded.notifications,
        strategicApprovals: loaded.strategicApprovals ?? MOCK_STRATEGIC_APPROVALS,
        weeklyReports: loaded.weeklyReports ?? [],
      });
    } else {
      set({ hydrated: true });
    }
  },

  persist: async () => {
    if (isBackendApiEnabled()) {
      // Never persist protected company records in unprotected AsyncStorage
      return;
    }
    const s = get();
    try {
      await localAsyncStorageRepository.saveState({
        version: 1,
        activeUserId: s.activeUserId,
        rememberMe: s.rememberMe,
        themePreference: s.themePreference,
        employees: s.employees,
        teams: s.teams,
        projects: s.projects,
        tasks: s.tasks,
        notifications: s.notifications,
        strategicApprovals: s.strategicApprovals,
        weeklyReports: s.weeklyReports,
      });
    } catch {
      set({ persistenceWarning: 'Unable to save prototype changes locally.' });
    }
  },

  resetDemoData: async () => {
    await localAsyncStorageRepository.clearState();
    const initial = buildInitialData();
    set({
      ...initial,
      activeTimer: null,
      persistenceWarning: null,
      hydrated: true,
    });
  },

  setNetworkAuthorized: (authorized) => {
    const changed = get().networkAuthorized !== authorized;
    if (!authorized) {
      if (changed && isBackendApiEnabled()) resetWorkspace(workspace.queue);
      get().reconcileTimerOnDisconnect();
    }
    set({ networkAuthorized: authorized });
    if (changed && authorized && get().activeUserId && isBackendApiEnabled()) {
      void get().hydrateFromBackend().catch(() => set({ persistenceWarning: 'Unable to refresh after reconnecting.' }));
    }
  },

  reconcileTimerOnDisconnect: () => {
    const timer = get().activeTimer;
    if (!timer || !timer.isRunning || !timer.startedAtMs) return;
    const elapsed = Math.max(0, Math.floor((Date.now() - timer.startedAtMs) / 1000));
    set({
      activeTimer: {
        ...timer,
        accumulatedSeconds: timer.accumulatedSeconds + elapsed,
        startedAtMs: null,
        isRunning: false,
      },
    });
  },

  loginWithDemoAccount: (employeeId, rememberMe = true) => {
    const emp = get().employees.find((e) => e.id === employeeId && e.isActive);
    if (!emp) {
      return { ok: false, error: 'Selected demo account was not found.' };
    }
    // Clear active timer & user-specific transient state on account switch
    set({
      activeUserId: emp.id,
      rememberMe,
      activeTimer: null,
    });
    void get().persist();
    return { ok: true, data: emp };
  },

  loginWithCredentials: (email, password, rememberMe = true) => {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();
    if (!trimmedEmail || !trimmedPassword) {
      return { ok: false, error: 'Email and password are required.' };
    }
    const emp = get().employees.find((e) => e.email.toLowerCase() === trimmedEmail && e.isActive);
    if (!emp) {
      return { ok: false, error: 'No demo employee matches that email address.' };
    }
    const preset = DEMO_ACCOUNT_PRESETS.find((p) => p.employeeId === emp.id);
    const expected = preset?.passwordHint ?? 'demo123';
    if (trimmedPassword !== expected && trimmedPassword !== 'workpulse') {
      return { ok: false, error: 'Invalid demo password. Use "demo123" for prototype access.' };
    }
    set({
      activeUserId: emp.id,
      rememberMe,
      activeTimer: null,
    });
    void get().persist();
    return { ok: true, data: emp };
  },

  logout: () => {
    const queue = workspace.queue;
    resetWorkspace();
    set({ editConflicts: [] });
    void queue?.clear().catch(() => set({ persistenceWarning: 'Unable to clear pending edits.' }));
    set((state) => ({
      activeUserId: null,
      activeTimer: null,
      ...(isBackendApiEnabled()
        ? {
            employees: [],
            teams: [],
            projects: [],
            tasks: [],
            notifications: [],
            strategicApprovals: [],
            weeklyReports: [],
          }
        : { employees: state.employees }),
    }));
    void logoutBackendSession();
    void get().persist();
  },

  hydrateFromBackend: async (afterWrite = false) => {
    const state = get();
    const actor = state.employees.find(e => e.id === state.activeUserId);
    if (!actor || !state.networkAuthorized || !isBackendApiEnabled()) return;
    const session = workspace;
    await session.refresh(actor.role, (data, rejected) => {
      if (session !== workspace || get().activeUserId !== actor.id || !get().networkAuthorized) return;
      if (!data.employees.some(e => e.id === actor.id)) data.employees = [actor, ...data.employees];
      const changes = reconcileWorkspace(get(), data);
      set({
        ...changes,
        activeTimer: data.activeTimer ?? get().activeTimer,
        editConflicts: session.queue?.conflicts ?? [],
      });
      if (rejected.length) {
        const names = rejected.map(id => changes.tasks.find(t => t.id === id)?.code ?? 'Unavailable task');
        set({ persistenceWarning: 'Review rejected or conflicting edits for ' + names.join(', ') });
      }
    }, afterWrite);
  },

  setBackendAuthenticatedActor: (actor, remember) => {
    resetWorkspace(new PendingTaskEdits('wp-edits-' + actor.organizationId + '-' + actor.profileId));
    const mapped: Employee = {
      id: actor.profileId,
      employeeCode: 'WP-LIVE',
      name: actor.name,
      email: actor.email,
      role: actor.role,
      title: actor.role.replace('_', ' ').toUpperCase(),
      avatarColor: '#4F46E5',
      teamId: actor.teamId,
      managedTeamIds: actor.managedTeamIds,
      managerId: actor.managerId,
      skills: [],
      weeklyCapacityHours: 40,
      plannedLeaveHours: 0,
      availability: 'available',
      experienceYears: 5,
      joinedAt: new Date().toISOString().slice(0, 10),
      isActive: actor.isActive,
    };
    set({
      ...buildInitialData(),
      themePreference: get().themePreference,
      editConflicts: [],
      activeUserId: mapped.id,
      rememberMe: remember,
      activeTimer: null,
      employees: [mapped],
    });
    void get().hydrateFromBackend().catch(() => set({ persistenceWarning: 'Workspace unavailable. Pull to refresh.' }));
  },

  setThemePreference: (pref) => {
    set({ themePreference: pref });
    void get().persist();
  },

  createTask: (input) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    if (!actor) return { ok: false, error: 'You must be signed in to create a task.' };

    if (!input.title.trim()) return { ok: false, error: 'Task title is required.' };
    if (!input.description.trim()) return { ok: false, error: 'Task description is required.' };
    if (isBefore(parseISO(input.dueDate), parseISO(input.startDate))) {
      return { ok: false, error: 'Due date cannot be earlier than start date.' };
    }
    if (input.estimatedHours !== null && !isValidPositiveHours(input.estimatedHours)) {
      return { ok: false, error: 'Estimated hours must be a finite number greater than zero.' };
    }

    const assignee = s.employees.find((e) => e.id === input.assigneeId && e.isActive);
    if (!assignee) return { ok: false, error: 'Selected assignee is inactive or does not exist.' };
    if (!canAssignToEmployee(actor, assignee, s.teams)) {
      return { ok: false, error: `You are not authorized to assign tasks to ${assignee.name}.` };
    }

    if (isBackendApiEnabled()) {
      void (async () => {
        try {
          const created = await apiRequest<{ id: string }>('/tasks', {
            method: 'POST',
            idempotencyKey: `create-${Date.now()}`,
            body: {
              title: input.title.trim(),
              description: input.description.trim(),
              projectId: input.projectId,
              category: input.category,
              teamId: input.owningTeamId ?? undefined,
              ownerId: input.ownerId,
              assigneeId: input.assigneeId,
              parentTaskId: input.parentTaskId ?? undefined,
              priority: input.priority,
              startDate: input.startDate,
              dueDate: input.dueDate,
              estimatedMinutes:
                input.estimatedHours !== null ? Math.round(input.estimatedHours * 60) : undefined,
              requiresReview: input.requiresReview,
              visibility: input.visibility,
              acceptanceCriteria: input.acceptanceCriteria,
              checklistTitles: input.checklistTitles,
              tags: input.tags,
              dependencyIds: input.dependencyIds,
              isRecurring: input.isRecurring,
              recurrenceRule: input.recurrenceRule,
            },
          });
          for (const att of input.initialAttachments ?? []) {
            if (att.contentBase64) {
              await apiRequest('/attachments/upload', {
                method: 'POST',
                body: {
                  taskId: created.id,
                  fileName: att.name,
                  contentType: att.contentType ?? 'image/jpeg',
                  contentBase64: att.contentBase64,
                  attachmentType: att.type,
                  description: att.description,
                },
              });
            }
          }
          await get().hydrateFromBackend(true);
        } catch (err) {
          set({
            persistenceWarning:
              err instanceof Error ? err.message : 'Unable to create task on backend.',
          });
        }
      })();
      return { ok: true };
    }

    const newId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    for (const depId of input.dependencyIds ?? []) {
      const cycleCheck = wouldCreateCircularDependency(newId, depId, s.tasks);
      if (cycleCheck.hasCycle) {
        return { ok: false, error: cycleCheck.reason ?? 'Invalid circular dependency.' };
      }
    }

    const nextNum = s.tasks.length + 101;
    const nowIso = new Date().toISOString();
    const task: Task = {
      id: newId,
      code: `WP-${nextNum}`,
      title: input.title.trim(),
      description: input.description.trim(),
      projectId: input.projectId,
      category: input.category,
      owningTeamId: input.owningTeamId ?? assignee.teamId ?? null,
      ownerId: input.ownerId || assignee.id,
      assigneeId: assignee.id,
      creatorId: actor.id,
      collaboratorIds: input.collaboratorIds ?? [],
      parentTaskId: input.parentTaskId ?? null,
      priority: input.priority,
      status: input.status ?? 'todo',
      startDate: input.startDate,
      dueDate: input.dueDate,
      originalDueDate: input.dueDate,
      estimatedHours: input.estimatedHours,
      actualHours: 0,
      progress: 0,
      acceptanceCriteria: (input.acceptanceCriteria ?? []).filter((c) => c.trim().length > 0),
      checklist: (input.checklistTitles ?? [])
        .filter((t) => t.trim().length > 0)
        .map((title, idx) => ({ id: `chk-${Date.now()}-${idx}`, title: title.trim(), completed: false })),
      tags: input.tags ?? [],
      dependencyIds: input.dependencyIds ?? [],
      requiresReview: input.requiresReview,
      visibility: input.visibility,
      attachments: (input.initialAttachments ?? []).map((att, idx) => ({
        id: `att-${Date.now()}-${idx}`,
        name: att.name,
        sizeLabel: att.sizeLabel,
        type: att.type,
        description: att.description?.trim() || undefined,
        previewUri: att.previewUri,
        uploadedBy: actor.id,
        uploadedAt: nowIso,
      })),
      workLogs: [],
      comments: [],
      reviewHistory: [],
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          actorId: actor.id,
          action: `Created task and assigned to ${assignee.name}`,
          toStatus: input.status ?? 'todo',
          timestamp: nowIso,
        },
      ],
      isArchived: false,
      isRecurring: Boolean(input.isRecurring),
      recurrenceRule: input.recurrenceRule,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newNotifications = [...s.notifications];
    if (assignee.id !== actor.id) {
      newNotifications.unshift(
        createNotification({
          recipientId: assignee.id,
          category: 'assignment',
          title: `New Task Assigned: ${task.code}`,
          message: `${actor.name} assigned "${task.title}" to you.`,
          priority: task.priority === 'critical' ? 'critical' : 'high',
          relatedTaskId: task.id,
          relatedTeamId: task.owningTeamId ?? undefined,
          relatedProjectId: task.projectId,
          actorId: actor.id,
        }),
      );
    }

    const updatedTasks = [task, ...s.tasks];
    const postWorkload = calculateEmployeeWorkload(assignee, updatedTasks);
    if (postWorkload.isOverallocated && assignee.managerId) {
      newNotifications.unshift(
        createNotification({
          recipientId: assignee.managerId,
          category: 'workload',
          title: `Workload Warning: ${assignee.name}`,
          message: `${assignee.name} is now at ${postWorkload.utilizationPct}% capacity after ${task.code}.`,
          priority: 'high',
          relatedTaskId: task.id,
          relatedTeamId: assignee.teamId ?? undefined,
          actorId: actor.id,
        }),
      );
    }

    set({ tasks: updatedTasks, notifications: newNotifications });
    void get().persist();
    return { ok: true, data: task };
  },

  updateTask: async (taskId, patch, baseVersion) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };
    if (!canEditTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'You do not have permission to edit this task.' };
    }
    if (patch.title !== undefined) {
      const title = patch.title.trim();
      patch = { ...patch, title };
      if (title.length < 3 || title.length > 160) {
        return { ok: false, error: 'Use 3 to 160 characters for the task title.' };
      }
    }
    if (patch.description !== undefined && patch.description.length > 2000) {
      return { ok: false, error: 'Keep the description within 2,000 characters.' };
    }
    if (patch.dueDate !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate) || !isMatch(patch.dueDate, 'yyyy-MM-dd'))) {
      return { ok: false, error: 'Enter a valid due date in YYYY-MM-DD format.' };
    }
    if (patch.dueDate && isBefore(parseISO(patch.dueDate), parseISO(task.startDate))) {
      return { ok: false, error: 'Due date cannot be earlier than start date.' };
    }
    if (patch.estimatedHours !== undefined && patch.estimatedHours !== null && !isValidPositiveHours(patch.estimatedHours)) {
      return { ok: false, error: 'Estimated hours must be a finite number greater than zero.' };
    }
    if (patch.progress !== undefined && !isValidProgress(patch.progress)) {
      return { ok: false, error: 'Progress must be a finite number between 0 and 100.' };
    }

    if (isBackendApiEnabled()) {
      const session = workspace;
      if (baseVersion !== undefined && task.version !== baseVersion) {
        return { ok: false, error: 'Task changed since opening. Reopen the editor to review the latest changes.' };
      }
      try {
        const { row, warning } = await session.edit(task, patch, () => get().hydrateFromBackend(true));
        if (session !== workspace) return { ok: false, error: 'Session changed. Refresh to verify the edit.' };
        if (warning) {
          set({ editConflicts: session.queue?.conflicts ?? [] });
          return { ok: true, warning };
        }
        if (s.editConflicts.some(edit => edit.taskId === taskId)) await get().discardEdit(taskId);
        if (session !== workspace) return { ok: true, warning: 'Saved in your previous session.' };
        if (row?.id === taskId && row.version && !patch.visibility) {
          set(state => ({ tasks: mergeTaskEdit(state.tasks, row) }));
          void workpulseQueryClient.invalidateQueries({ queryKey: ['workpulse'] });
          return { ok: true, data: get().tasks.find(item => item.id === taskId) };
        }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Could not save this task.' };
      }
      try {
        await get().hydrateFromBackend(true);
        return { ok: true, data: get().tasks.find((item) => item.id === taskId) };
      } catch {
        return { ok: true, warning: 'Changes saved. Refresh to see the latest task details.' };
      }
    }

    const nowIso = new Date().toISOString();
    const updated: Task = {
      ...task,
      ...patch,
      // Preserve originalDueDate when deadlines are revised!
      originalDueDate: task.originalDueDate,
      updatedAt: nowIso,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          actorId: actor.id,
          action: patch.dueDate && patch.dueDate !== task.dueDate ? `Revised due date to ${patch.dueDate}` : 'Updated task details',
          timestamp: nowIso,
        },
        ...task.activityHistory,
      ],
    };

    set({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) });
    void get().persist();
    return { ok: true, data: updated };
  },

  transitionTaskStatus: (taskId, nextStatus, context = {}) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };

    const validation = validateTransition(actor, task, nextStatus, s.tasks, s.employees, s.teams, context);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/tasks/${taskId}/transition`,
        'POST',
        mapTransitionBody(
          nextStatus,
          task.version ?? 1,
          context.reason,
          context.feedback,
          context.revisedProgress,
        ),
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    const updated = applyTaskTransition(actor, task, nextStatus, context);
    const newNotifications = [...s.notifications];
    let nextTasks = s.tasks.map((t) => (t.id === taskId ? updated : t));

    // Generate next recurring task occurrence when a recurring task is completed
    if (nextStatus === 'completed' && task.isRecurring) {
      const rule = task.recurrenceRule ?? 'weekly';
      const shiftDate = (isoDate: string) => {
        const d = parseISO(isoDate);
        const shifted =
          rule === 'daily'
            ? addDays(d, 1)
            : rule === 'biweekly'
              ? addDays(d, 14)
              : rule === 'monthly'
                ? addMonths(d, 1)
                : addDays(d, 7);
        return format(shifted, 'yyyy-MM-dd');
      };
      const nextCodeNum = s.tasks.length + 101;
      const nowIso = new Date().toISOString();
      const nextOccurrence: Task = {
        ...task,
        id: `task-${Date.now()}-rec`,
        code: `WP-${nextCodeNum}`,
        status: 'todo',
        startDate: shiftDate(task.startDate),
        dueDate: shiftDate(task.dueDate),
        originalDueDate: shiftDate(task.dueDate),
        actualHours: 0,
        progress: 0,
        checklist: task.checklist.map((c, idx) => ({ ...c, id: `chk-${Date.now()}-${idx}`, completed: false })),
        workLogs: [],
        comments: [],
        reviewHistory: [],
        submittedForReviewAt: undefined,
        completedAt: undefined,
        blockerReason: undefined,
        reopenedReason: undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
        activityHistory: [
          {
            id: `act-${Date.now()}-rec`,
            actorId: actor.id,
            action: `Auto-scheduled next ${rule} occurrence from ${task.code}`,
            toStatus: 'todo',
            timestamp: nowIso,
          },
        ],
      };
      nextTasks = [nextOccurrence, ...nextTasks];
    }

    // Generate contextual notifications using centralized reviewer resolution
    if (nextStatus === 'in_review') {
      const resolution = resolveAuthorizedReviewer(updated, s.employees, s.teams);
      if (resolution.reviewer) {
        const alreadyUnread = newNotifications.some(
          (n) =>
            !n.isRead &&
            n.recipientId === resolution.reviewer!.id &&
            n.relatedTaskId === task.id &&
            n.category === 'review_request',
        );
        if (!alreadyUnread) {
          newNotifications.unshift(
            createNotification({
              recipientId: resolution.reviewer.id,
              category: 'review_request',
              title: `Review Requested: ${task.code}`,
              message: `${actor.name} submitted "${task.title}" for review.`,
              priority: 'high',
              relatedTaskId: task.id,
              relatedTeamId: task.owningTeamId ?? undefined,
              actorId: actor.id,
            }),
          );
        }
      }
    } else if (nextStatus === 'completed' && task.status === 'in_review') {
      newNotifications.unshift(
        createNotification({
          recipientId: task.assigneeId,
          category: 'approval',
          title: `Task Approved: ${task.code}`,
          message: `${actor.name} approved "${task.title}".`,
          priority: 'normal',
          relatedTaskId: task.id,
          relatedTeamId: task.owningTeamId ?? undefined,
          actorId: actor.id,
        }),
      );
    } else if (nextStatus === 'rework_required') {
      newNotifications.unshift(
        createNotification({
          recipientId: task.assigneeId,
          category: 'rework',
          title: `Rework Requested: ${task.code}`,
          message: `${actor.name}: ${context.feedback ?? 'Please address review feedback.'}`,
          priority: 'high',
          relatedTaskId: task.id,
          relatedTeamId: task.owningTeamId ?? undefined,
          actorId: actor.id,
        }),
      );
    } else if (nextStatus === 'blocked') {
      const team = s.teams.find((t) => t.id === task.owningTeamId);
      const escalateId = team?.leadId ?? actor.managerId ?? 'emp-cto-1';
      if (escalateId && escalateId !== actor.id) {
        newNotifications.unshift(
          createNotification({
            recipientId: escalateId,
            category: 'blocker',
            title: `Blocker Reported: ${task.code}`,
            message: `${actor.name} flagged "${task.title}": ${context.reason}`,
            priority: 'critical',
            relatedTaskId: task.id,
            relatedTeamId: task.owningTeamId ?? undefined,
            actorId: actor.id,
          }),
        );
      }
    }

    set({
      tasks: nextTasks,
      notifications: newNotifications,
    });
    void get().persist();
    return { ok: true, data: updated };
  },

  reassignTask: (taskId, newAssigneeId) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    const newAssignee = s.employees.find((e) => e.id === newAssigneeId && e.isActive);
    if (!actor || !task || !newAssignee) return { ok: false, error: 'Task or active employee not found.' };

    if (task.assigneeId === newAssigneeId) {
      return { ok: false, error: `${newAssignee.name} is already assigned to this task.` };
    }
    if (!canEditTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'You do not have permission to reassign this task.' };
    }
    if (!canAssignToEmployee(actor, newAssignee, s.teams)) {
      return { ok: false, error: `Cross-team assignment to ${newAssignee.name} is not permitted.` };
    }

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/tasks/${taskId}/assign`,
        'POST',
        { assigneeId: newAssigneeId, version: task.version ?? 1 },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    const previousAssigneeId = task.assigneeId;
    const nowIso = new Date().toISOString();
    const updated: Task = {
      ...task,
      assigneeId: newAssignee.id,
      updatedAt: nowIso,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          actorId: actor.id,
          action: `Reassigned task to ${newAssignee.name}`,
          timestamp: nowIso,
        },
        ...task.activityHistory,
      ],
    };

    const nextTasks = s.tasks.map((t) => (t.id === taskId ? updated : t));
    const newNotifications = [...s.notifications];
    if (newAssignee.id !== actor.id) {
      newNotifications.unshift(
        createNotification({
          recipientId: newAssignee.id,
          category: 'reassignment',
          title: `Task Reassigned: ${task.code}`,
          message: `${actor.name} reassigned "${task.title}" to you.`,
          priority: 'high',
          relatedTaskId: task.id,
          relatedTeamId: task.owningTeamId ?? undefined,
          actorId: actor.id,
        }),
      );
    }
    if (previousAssigneeId && previousAssigneeId !== actor.id && previousAssigneeId !== newAssignee.id) {
      newNotifications.unshift(
        createNotification({
          recipientId: previousAssigneeId,
          category: 'reassignment',
          title: `Task Handed Off: ${task.code}`,
          message: `${actor.name} reassigned "${task.title}" to ${newAssignee.name}.`,
          priority: 'normal',
          relatedTaskId: task.id,
          relatedTeamId: task.owningTeamId ?? undefined,
          actorId: actor.id,
        }),
      );
    }

    const postWorkload = calculateEmployeeWorkload(newAssignee, nextTasks);
    if (postWorkload.isOverallocated && newAssignee.managerId) {
      newNotifications.unshift(
        createNotification({
          recipientId: newAssignee.managerId,
          category: 'workload',
          title: `Workload Warning: ${newAssignee.name}`,
          message: `${newAssignee.name} is now at ${postWorkload.utilizationPct}% capacity after ${task.code}.`,
          priority: 'high',
          relatedTaskId: task.id,
          relatedTeamId: newAssignee.teamId ?? undefined,
          actorId: actor.id,
        }),
      );
    }

    set({ tasks: nextTasks, notifications: newNotifications });
    void get().persist();
    return { ok: true, data: updated };
  },

  toggleChecklistItem: (taskId, itemId) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };
    if (!canEditTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'Read-only access: cannot modify checklist.' };
    }
    const updatedChecklist = task.checklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item,
    );
    const completedCount = updatedChecklist.filter((i) => i.completed).length;
    const progress =
      updatedChecklist.length > 0 ? Math.round((completedCount / updatedChecklist.length) * 100) : task.progress;

    const updated: Task = {
      ...task,
      checklist: updatedChecklist,
      progress: task.status === 'completed' ? 100 : progress,
      updatedAt: new Date().toISOString(),
    };
    set({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) });
    void get().persist();
    return { ok: true, data: updated };
  },

  addWorkLog: (taskId, hours, note) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };
    if (!canEditTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'Read-only access: you cannot log work on this task.' };
    }
    if (!isValidPositiveHours(hours)) return { ok: false, error: 'Hours must be a finite number greater than zero.' };

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/tasks/${taskId}/work-logs`,
        'POST',
        { loggedMinutes: Math.max(1, Math.round(hours * 60)), note },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    const nowIso = new Date().toISOString();
    const updated: Task = {
      ...task,
      actualHours: Number((task.actualHours + hours).toFixed(2)),
      workLogs: [
        {
          id: `wl-${Date.now()}`,
          employeeId: actor.id,
          hours: Number(hours.toFixed(2)),
          note: note.trim() || 'Work session logged',
          loggedAt: nowIso,
        },
        ...task.workLogs,
      ],
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          actorId: actor.id,
          action: `Logged ${hours.toFixed(1)}h of work`,
          detail: note.trim() || undefined,
          timestamp: nowIso,
        },
        ...task.activityHistory,
      ],
      updatedAt: nowIso,
    };

    set({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) });
    void get().persist();
    return { ok: true, data: updated };
  },

  addTaskComment: (taskId, body) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };
    if (!canViewTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'You do not have permission to comment on this task.' };
    }
    if (!body.trim()) return { ok: false, error: 'Comment cannot be empty.' };

    const trimmed = body.trim();
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/tasks/${taskId}/comments`,
        'POST',
        { body: trimmed },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }
    const lowerBody = trimmed.toLowerCase();
    const mentionedEmployees = s.employees.filter((emp) => {
      if (emp.id === actor.id || !emp.isActive) return false;
      if (!canViewEmployee(actor, emp, s.employees, s.teams)) return false;
      const firstName = emp.name.split(' ')[0]?.toLowerCase() ?? '';
      return lowerBody.includes(`@${emp.name.toLowerCase()}`) || (firstName.length >= 2 && lowerBody.includes(`@${firstName}`));
    });

    const nowIso = new Date().toISOString();
    const updated: Task = {
      ...task,
      comments: [
        ...task.comments,
        {
          id: `cmt-${Date.now()}`,
          authorId: actor.id,
          body: trimmed,
          createdAt: nowIso,
          mentions: mentionedEmployees.map((e) => e.id),
        },
      ],
      updatedAt: nowIso,
    };

    const newNotifications = [...s.notifications];
    for (const mentioned of mentionedEmployees) {
      newNotifications.unshift(
        createNotification({
          recipientId: mentioned.id,
          category: 'mention',
          title: `Mentioned on ${task.code}`,
          message: `${actor.name} mentioned you: "${trimmed.slice(0, 80)}"`,
          priority: 'normal',
          relatedTaskId: task.id,
          relatedTeamId: task.owningTeamId ?? undefined,
          actorId: actor.id,
        }),
      );
    }

    set({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)), notifications: newNotifications });
    void get().persist();
    return { ok: true, data: updated };
  },

  addAttachment: (taskId, input) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };
    if (!canEditTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'Read-only access: cannot add attachments.' };
    }
    if (!input.name.trim()) return { ok: false, error: 'Attachment name is required.' };

    const nowIso = new Date().toISOString();
    const updated: Task = {
      ...task,
      attachments: [
        ...task.attachments,
        {
          id: `att-${Date.now()}`,
          name: input.name.trim(),
          sizeLabel: input.sizeLabel.trim() || '120 KB',
          type: input.type,
          description: input.description?.trim() || undefined,
          previewUri: input.previewUri,
          uploadedBy: actor.id,
          uploadedAt: nowIso,
        },
      ],
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          actorId: actor.id,
          action: `Attached ${input.name.trim()}`,
          timestamp: nowIso,
        },
        ...task.activityHistory,
      ],
      updatedAt: nowIso,
    };
    set({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) });
    void get().persist();
    return { ok: true, data: updated };
  },

  removeAttachment: (taskId, attachmentId) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };
    if (!canEditTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'Read-only access: cannot remove attachments.' };
    }
    const updated: Task = {
      ...task,
      attachments: task.attachments.filter((a) => a.id !== attachmentId),
      updatedAt: new Date().toISOString(),
    };
    set({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) });
    void get().persist();
    return { ok: true, data: updated };
  },

  archiveTask: (taskId) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const task = s.tasks.find((t) => t.id === taskId);
    if (!actor || !task) return { ok: false, error: 'Task not found.' };
    if (!canEditTask(actor, task, s.employees, s.teams)) {
      return { ok: false, error: 'You do not have permission to archive this task.' };
    }
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/tasks/${taskId}`,
        'PATCH',
        { isArchived: true },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }
    set({
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, isArchived: true, updatedAt: new Date().toISOString() } : t)),
    });
    void get().persist();
    return { ok: true };
  },

  startTimer: (taskId) => {
    if (get().activeTimer) {
      set({
        persistenceWarning:
          'A work timer is already running or paused. Stop it before starting another.',
      });
      return;
    }
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/work-logs/timer/start',
        'POST',
        { taskId },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
    }
    set({
      activeTimer: {
        taskId,
        startedAtMs: Date.now(),
        accumulatedSeconds: 0,
        isRunning: true,
      },
    });
    void get().persist();
  },

  pauseTimer: () => {
    const timer = get().activeTimer;
    if (!timer || !timer.isRunning || !timer.startedAtMs) return;
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/work-logs/timer/pause',
        'POST',
        {},
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
    }
    const elapsed = Math.floor((Date.now() - timer.startedAtMs) / 1000);
    set({
      activeTimer: {
        ...timer,
        accumulatedSeconds: timer.accumulatedSeconds + elapsed,
        startedAtMs: null,
        isRunning: false,
      },
    });
  },

  resumeTimer: () => {
    const timer = get().activeTimer;
    if (!timer || timer.isRunning) return;
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/work-logs/timer/resume',
        'POST',
        {},
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
    }
    set({
      activeTimer: {
        ...timer,
        startedAtMs: Date.now(),
        isRunning: true,
      },
    });
  },

  stopAndLogTimer: (note) => {
    const timer = get().activeTimer;
    if (!timer) return { ok: false, error: 'No active timer.' };
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/work-logs/timer/stop',
        'POST',
        { note: note ?? 'Tracked via WorkPulse work timer' },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      set({ activeTimer: null });
      return { ok: true };
    }
    const extra = timer.isRunning && timer.startedAtMs ? Math.floor((Date.now() - timer.startedAtMs) / 1000) : 0;
    const totalSeconds = Math.max(60, timer.accumulatedSeconds + extra); // minimum 1m for demo feedback
    const hours = Number((totalSeconds / 3600).toFixed(2));
    const res = get().addWorkLog(timer.taskId, hours, note ?? 'Tracked via WorkPulse work timer');
    if (res.ok) {
      set({ activeTimer: null });
      return { ok: true };
    }
    return { ok: false, error: res.error };
  },

  createTeam: (input, options = {}) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    if (!actor) return { ok: false, error: 'Not signed in.' };

    const result = executeCreateTeam({
      actor,
      input,
      employees: s.employees,
      teams: s.teams,
      tasks: s.tasks,
      activeTimerTaskId: s.activeTimer?.taskId ?? null,
      activeTimerRunning: Boolean(s.activeTimer?.isRunning),
      allowHandoverOverride: options.allowHandoverOverride,
    });

    if (!result.ok || !result.teams || !result.employees || !result.createdTeam) {
      return { ok: false, error: result.error ?? 'Unable to create team.' };
    }

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/teams',
        'POST',
        input,
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    set({ teams: result.teams, employees: result.employees });
    void get().persist();
    return { ok: true, data: result.createdTeam };
  },

  addMembersToTeam: (teamId, employeeIds, options = {}) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    const targetTeam = s.teams.find((t) => t.id === teamId);
    if (!actor || !targetTeam) return { ok: false, error: 'Team not found.' };

    const result = executeAddMembersToTeam({
      actor,
      teamId,
      employeeIds,
      employees: s.employees,
      teams: s.teams,
      tasks: s.tasks,
      activeTimerTaskId: s.activeTimer?.taskId ?? null,
      activeTimerRunning: Boolean(s.activeTimer?.isRunning),
      allowHandoverOverride: options.allowHandoverOverride,
    });

    if (!result.ok || !result.teams || !result.employees) {
      return { ok: false, error: result.error ?? 'Unable to add members.' };
    }

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/teams/${teamId}/members`,
        'POST',
        { employeeIds },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    const newNotifications = [...s.notifications];
    for (const empId of result.addedIds ?? []) {
      if (empId !== actor.id) {
        newNotifications.unshift(
          createNotification({
            recipientId: empId,
            category: 'assignment',
            title: `Added to ${targetTeam.name}`,
            message: `${actor.name} added you to ${targetTeam.name}.`,
            priority: 'normal',
            relatedTeamId: targetTeam.id,
            actorId: actor.id,
          }),
        );
      }
    }

    set({ teams: result.teams, employees: result.employees, notifications: newNotifications });
    void get().persist();
    return { ok: true };
  },

  removeMemberFromTeam: (teamId, employeeId, options = {}) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    if (!actor) return { ok: false, error: 'Not signed in.' };

    const result = executeRemoveMemberFromTeam({
      actor,
      teamId,
      employeeId,
      employees: s.employees,
      teams: s.teams,
      tasks: s.tasks,
      activeTimerTaskId: s.activeTimer?.taskId ?? null,
      activeTimerRunning: Boolean(s.activeTimer?.isRunning),
      allowHandoverOverride: options.allowHandoverOverride,
    });

    if (!result.ok || !result.teams || !result.employees) {
      return { ok: false, error: result.error ?? 'Unable to remove member.' };
    }

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/teams/${teamId}/members/${employeeId}`,
        'DELETE',
        undefined,
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    set({ teams: result.teams, employees: result.employees });
    void get().persist();
    return { ok: true };
  },

  transferEmployeeTeam: (employeeId, newTeamId, options = {}) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    if (!actor) return { ok: false, error: 'Not signed in.' };

    const result = executeTransferEmployeeTeam({
      actor,
      employeeId,
      newTeamId,
      employees: s.employees,
      teams: s.teams,
      tasks: s.tasks,
      activeTimerTaskId: s.activeTimer?.taskId ?? null,
      activeTimerRunning: Boolean(s.activeTimer?.isRunning),
      allowHandoverOverride: options.allowHandoverOverride,
    });

    if (!result.ok || !result.teams || !result.employees) {
      return { ok: false, error: result.error ?? 'Unable to transfer employee.' };
    }

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/teams/transfer',
        'POST',
        {
          employeeId,
          toTeamId: newTeamId,
          reason: 'Authorized management team transfer',
          handoverSummary: options.allowHandoverOverride ? 'Handover approved' : undefined,
        },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    set({ teams: result.teams, employees: result.employees });
    void get().persist();
    return { ok: true };
  },

  decideStrategicApproval: (approvalId, decision) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    if (!actor || !canApproveStrategic(actor)) {
      return { ok: false, error: 'Only the CTO can approve or reject strategic requests.' };
    }
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/strategic-approvals/${approvalId}/decide`,
        'POST',
        { decision },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }
    set({
      strategicApprovals: s.strategicApprovals.map((sa) =>
        sa.id === approvalId ? { ...sa, status: decision, decidedAt: new Date().toISOString() } : sa,
      ),
    });
    void get().persist();
    return { ok: true };
  },

  markNotificationRead: (notificationId) => {
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        `/notifications/${notificationId}/read`,
        'PATCH',
        {},
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return;
    }
    set({
      notifications: get().notifications.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n)),
    });
    void get().persist();
  },

  markAllNotificationsRead: () => {
    const uid = get().activeUserId;
    if (!uid) return;
    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/notifications/read-all',
        'POST',
        {},
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return;
    }
    set({
      notifications: get().notifications.map((n) => (n.recipientId === uid ? { ...n, isRead: true } : n)),
    });
    void get().persist();
  },

  saveWeeklyReport: (summaryText, completedTaskIds, hoursLogged, submit) => {
    const s = get();
    if (!s.networkAuthorized) return { ok: false, error: 'Action blocked: Company intranet access is not verified.' };
    const actor = s.employees.find((e) => e.id === s.activeUserId);
    if (!actor) return { ok: false, error: 'Not signed in.' };

    if (isBackendApiEnabled()) {
      void dispatchBackendWrite(
        '/reports/weekly',
        'POST',
        {
          weekLabel: 'Current Sprint Week',
          summaryText,
          status: submit ? 'submitted' : 'draft',
        },
        () => get().hydrateFromBackend(true),
        (msg) => set({ persistenceWarning: msg }),
      );
      return { ok: true };
    }

    const nowIso = new Date().toISOString();
    const existing = s.weeklyReports.find((r) => r.employeeId === actor.id);
    const report: WeeklyReportDraft = {
      id: existing?.id ?? `wr-${Date.now()}`,
      employeeId: actor.id,
      weekLabel: 'Current Sprint Week',
      summaryText,
      completedTaskIds,
      hoursLogged,
      status: submit ? 'submitted' : 'draft',
      updatedAt: nowIso,
      submittedAt: submit ? nowIso : existing?.submittedAt,
    };

    const nextReports = existing
      ? s.weeklyReports.map((r) => (r.id === existing.id ? report : r))
      : [report, ...s.weeklyReports];

    set({ weeklyReports: nextReports });
    void get().persist();
    return { ok: true, data: report };
  },
}));

export function useActiveTheme() {
  const pref = useAppStore((s) => s.themePreference);
  // Import dynamically to avoid circular dependency; resolved in component hook
  return pref;
}
