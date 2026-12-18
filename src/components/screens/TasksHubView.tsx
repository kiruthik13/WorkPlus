import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react-native';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import {
  BottomSheetModal,
  Card,
  EmptyState,
  PrimaryButton,
  ScreenContainer,
  SegmentedControl,
  StatusBadge,
} from '@/components/ui/Primitives';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { TaskCard } from '@/components/tasks/TaskCard';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { useAppStore } from '@/stores/useAppStore';
import { getVisibleTasks } from '@/permissions/rbac';
import { ALLOWED_TRANSITIONS } from '@/features/tasks/lifecycle';
import { isTaskOverdue } from '@/features/analytics/analyticsEngine';
import { sortTasksByActionUrgency } from '@/features/tasks/taskGrouping';
import { STATUS_LABELS } from '@/constants/labels';
import { formatHumanDate } from '@/utils/formatters';
import { Task, TaskStatus } from '@/types/domain';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

type ViewMode = 'list' | 'kanban' | 'calendar';
type CalendarScale = 'month' | 'week' | 'day';

const KANBAN_COLUMNS: TaskStatus[] = [
  'todo',
  'in_progress',
  'blocked',
  'in_review',
  'rework_required',
  'completed',
];

export function TasksHubView({
  title = 'Tasks',
  subtitle = 'Unified Task Engine',
  defaultScope = 'all',
  initialViewMode = 'list',
}: {
  title?: string;
  subtitle?: string;
  defaultScope?: 'all' | 'mine';
  initialViewMode?: ViewMode;
}) {
  const { colors } = useTheme();
  const { isMobile } = useResponsiveLayout();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const transitionTaskStatus = useAppStore((s) => s.transitionTaskStatus);

  const employeeById = useMemo(() => new Map(employees.map(e => [e.id, e])), [employees]);
  const projectById = useMemo(() => new Map(projects.map(p => [p.id, p])), [projects]);
  const actor = activeUserId ? employeeById.get(activeUserId) : undefined;

  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode);
  const [kanbanStatus, setKanbanStatus] = useState<TaskStatus>('in_progress');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [scope, setScope] = useState<'all' | 'mine'>(defaultScope);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [sortBy, setSortBy] = useState<'actionable' | 'due' | 'priority'>('actionable');
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);

  // Kanban move modal
  const [moveTargetTask, setMoveTargetTask] = useState<Task | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [selectedNextStatus, setSelectedNextStatus] = useState<TaskStatus | null>(null);

  // Calendar state
  const [calendarScale, setCalendarScale] = useState<CalendarScale>('month');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  const visibleTasks = useMemo(() => {
    if (!actor) return [];
    return getVisibleTasks(actor, tasks, employees, teams).filter((t) => !t.isArchived);
  }, [actor, tasks, employees, teams]);

  const filteredTasks = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const priorityRank = { critical: 0, high: 1, medium: 2, low: 3 };

    const filtered = visibleTasks.filter((t) => {
      if (scope === 'mine' && t.assigneeId !== actor?.id && t.ownerId !== actor?.id) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const match =
          t.title.toLowerCase().includes(q) ||
          t.code.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });

    if (sortBy === 'actionable') {
      return sortTasksByActionUrgency(filtered);
    }
    return filtered.sort((a, b) => {
      if (sortBy === 'priority') {
        return priorityRank[a.priority] - priorityRank[b.priority];
      }
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [visibleTasks, scope, statusFilter, deferredSearch, sortBy, actor?.id]);

  const activeFilterCount =
    (scope !== defaultScope ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0) + (sortBy !== 'actionable' ? 1 : 0);

  const calendarDays = useMemo(() => {
    if (calendarScale === 'day') return [selectedDate];
    if (calendarScale === 'week') {
      const start = startOfWeek(selectedDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const start = startOfWeek(startOfMonth(selectedDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(selectedDate), { weekStartsOn: 1 });
    const days: Date[] = [];
    let cur = start;
    while (cur <= end) {
      days.push(cur);
      cur = addDays(cur, 1);
    }
    return days;
  }, [calendarScale, selectedDate]);

  const grouped = useMemo(() => {
    const index = new Map<string, Task[]>();
    if (viewMode !== 'list') {
      for (const task of filteredTasks) {
        const key = viewMode === 'calendar' ? task.dueDate.slice(0, 10) : task.status;
        const bucket = index.get(key);
        if (bucket) bucket.push(task);
        else index.set(key, [task]);
      }
    }
    return index;
  }, [filteredTasks, viewMode]);

  const tasksOnSelectedDate = grouped.get(format(selectedDate, 'yyyy-MM-dd')) ?? [];
  const statusTasks = grouped.get(kanbanStatus) ?? [];
  const renderTask = useCallback(({ item }: { item: Task }) => (
    <TaskCard
      task={item}
      assignee={employeeById.get(item.assigneeId)}
      project={projectById.get(item.projectId)}
      onPress={() => router.push(`/task/${item.id}` as never)}
      showDivider
    />
  ), [employeeById, projectById]);

  const handleConfirmMove = () => {
    if (!moveTargetTask || !selectedNextStatus) return;
    const res = transitionTaskStatus(moveTargetTask.id, selectedNextStatus, {
      reason: reasonInput,
      feedback: reasonInput,
    });
    if (!res.ok) {
      showToast({ type: 'error', title: 'Transition Blocked', message: res.error ?? 'Unable to move task.' });
      return;
    }
    showToast({ type: 'success', title: 'Task Updated', message: `${moveTargetTask.code} moved to ${STATUS_LABELS[selectedNextStatus]}.` });
    setMoveTargetTask(null);
    setSelectedNextStatus(null);
    setReasonInput('');
  };

  if (!actor) return null;

  return (
    <ScreenContainer scroll={viewMode === 'calendar' || (viewMode === 'list' && filteredTasks.length === 0)}>
      <DashboardHeader title={title} subtitle={subtitle} />

      <SegmentedControl
        value={viewMode}
        onChange={setViewMode}
        options={[
          { value: 'list', label: 'List' },
          { value: 'kanban', label: 'Kanban' },
          { value: 'calendar', label: 'Calendar' },
        ]}
      />

      {/* Compact Search & Filter Bar */}
      <View style={styles.searchRow}>
        <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Search size={ICON_SIZES.sm} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search tasks by code or title..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <X size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => setFilterSheetVisible(true)}
          accessibilityLabel="Filter and sort"
          style={[
            styles.filterBtn,
            {
              backgroundColor: activeFilterCount > 0 ? colors.primarySoft : colors.surface,
              borderColor: activeFilterCount > 0 ? colors.primary : colors.border,
            },
          ]}>
          <SlidersHorizontal size={ICON_SIZES.md} color={activeFilterCount > 0 ? colors.primary : colors.text} />
          {activeFilterCount > 0 ? (
            <View style={[styles.filterBadge, { backgroundColor: colors.primary }]}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* Active Filter Summary */}
      {activeFilterCount > 0 ? (
        <View style={styles.activeFilterBar}>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, flex: 1 }]}>
            Showing {filteredTasks.length} • {scope === 'mine' ? 'My Tasks' : 'All Authorized'}
            {statusFilter !== 'all' ? ` • ${STATUS_LABELS[statusFilter]}` : ''}
            {sortBy !== 'due' ? ' • By Priority' : ''}
          </Text>
          <Pressable
            onPress={() => {
              setScope(defaultScope);
              setStatusFilter('all');
              setSortBy('due');
            }}
            hitSlop={8}>
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>Clear</Text>
          </Pressable>
        </View>
      ) : null}

      {/* LIST VIEW */}
      {viewMode === 'list' ? (
        filteredTasks.length === 0 ? (
          <EmptyState
            icon={<List size={22} color={colors.primary} />}
            title={visibleTasks.length ? 'No tasks match this view' : 'Your task list is clear'}
            description={visibleTasks.length ? 'Clear the search and filters to see all available tasks.' : 'Create a task to set an owner and a due date.'}
            actionLabel={visibleTasks.length ? 'Show all tasks' : 'Create task'}
            onAction={() => {
              if (!visibleTasks.length) return router.push('/task/create' as never);
              setSearchQuery('');
              setScope('all');
              setStatusFilter('all');
            }}
          />
        ) : (
          <VirtualTaskList tasks={filteredTasks} renderTask={renderTask} />
        )
      ) : null}

      {/* KANBAN VIEW */}
      {viewMode === 'kanban' ? (
        isMobile ? (
          <View style={{ flex: 1 }}>
            <ScrollView
              horizontal
              style={{ flexGrow: 0 }}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: SPACING.md, alignItems: 'center' }}>
              {KANBAN_COLUMNS.map((st) => {
                const count = grouped.get(st)?.length ?? 0;
                const active = kanbanStatus === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => setKanbanStatus(st)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text numberOfLines={1} style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.text }]}>
                      {STATUS_LABELS[st]} ({count})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
              {statusTasks.length === 0 ? (
                <EmptyState
                  icon={<List size={22} color={colors.primary} />}
                  title={`No ${STATUS_LABELS[kanbanStatus]} Tasks`}
                  description="Switch status tabs above or move a task into this column."
                />
              ) : (
                statusTasks
                  .map((task) => (
                    <Card
                      key={task.id}
                      onPress={() => router.push(`/task/${task.id}` as never)}
                      style={{ marginBottom: SPACING.sm, padding: SPACING.md }}>
                      <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>{task.code}</Text>
                      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginTop: 4 }]} numberOfLines={2}>
                        {task.title}
                      </Text>
                      <View style={styles.kanbanCardFooter}>
                        <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary }]}>
                          {formatHumanDate(task.dueDate)}
                        </Text>
                        <Pressable
                          onPress={() => {
                            setMoveTargetTask(task);
                            setSelectedNextStatus(ALLOWED_TRANSITIONS[task.status]?.[0] ?? null);
                            setReasonInput('');
                          }}
                          hitSlop={6}
                          style={[styles.movePill, { backgroundColor: colors.primarySoft }]}>
                          <Text style={[TYPOGRAPHY.micro, { color: colors.primary }]}>Move</Text>
                          <ArrowRight size={12} color={colors.primary} />
                        </Pressable>
                      </View>
                    </Card>
                  ))
              )}
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={304}
            contentContainerStyle={styles.kanbanContainer}>
            {KANBAN_COLUMNS.map((colStatus) => {
              const colTasks = grouped.get(colStatus) ?? [];
              return (
                <View
                  key={colStatus}
                  style={[styles.kanbanCol, { backgroundColor: colors.elevatedSurface, borderColor: colors.border }]}>
                  <View style={styles.kanbanColHeader}>
                    <StatusBadge status={colStatus} />
                    <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
                      {colTasks.length}
                    </Text>
                  </View>

                  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
                    {colTasks.length === 0 ? (
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, textAlign: 'center', marginTop: 20 }]}>
                        No tasks
                      </Text>
                    ) : (
                      colTasks.map((task) => (
                        <Card
                          key={task.id}
                          onPress={() => router.push(`/task/${task.id}` as never)}
                          style={{ marginBottom: SPACING.sm, padding: SPACING.md }}>
                          <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>{task.code}</Text>
                          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginTop: 4 }]} numberOfLines={2}>
                            {task.title}
                          </Text>
                          <View style={styles.kanbanCardFooter}>
                            <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
                              {formatHumanDate(task.dueDate)}
                            </Text>
                            <Pressable
                              onPress={() => {
                                setMoveTargetTask(task);
                                setSelectedNextStatus(ALLOWED_TRANSITIONS[task.status]?.[0] ?? null);
                                setReasonInput('');
                              }}
                              hitSlop={6}
                              style={[styles.movePill, { backgroundColor: colors.primarySoft }]}>
                              <Text style={[TYPOGRAPHY.micro, { color: colors.primary }]}>Move</Text>
                              <ArrowRight size={12} color={colors.primary} />
                            </Pressable>
                          </View>
                        </Card>
                      ))
                    )}
                  </ScrollView>
                </View>
              );
            })}
          </ScrollView>
        )
      ) : null}

      {/* CALENDAR VIEW */}
      {viewMode === 'calendar' ? (
        <View style={{ gap: SPACING.xxl }}>
          <Card>
            <View style={styles.calHeader}>
              <Pressable onPress={() => setSelectedDate(addDays(selectedDate, calendarScale === 'day' ? -1 : -7))} hitSlop={10}>
                <ChevronLeft size={20} color={colors.text} />
              </Pressable>
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                {format(selectedDate, calendarScale === 'month' ? 'MMMM yyyy' : 'MMM d, yyyy')}
              </Text>
              <Pressable onPress={() => setSelectedDate(addDays(selectedDate, calendarScale === 'day' ? 1 : 7))} hitSlop={10}>
                <ChevronRight size={20} color={colors.text} />
              </Pressable>
            </View>

            <SegmentedControl
              value={calendarScale}
              onChange={setCalendarScale}
              options={[
                { value: 'month', label: 'Month' },
                { value: 'week', label: 'Week' },
                { value: 'day', label: 'Day' },
              ]}
            />

            {calendarScale !== 'day' ? (
              <View style={styles.calGrid}>
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                  <Text key={i} style={[styles.calDayLabel, TYPOGRAPHY.micro, { color: colors.textMuted }]}>
                    {d}
                  </Text>
                ))}
                {calendarDays.map((dayDate, idx) => {
                  const dayTasks = grouped.get(format(dayDate, 'yyyy-MM-dd')) ?? [];
                  const hasOverdue = dayTasks.some((t) => isTaskOverdue(t));
                  const selected = isSameDay(dayDate, selectedDate);
                  const inMonth = isSameMonth(dayDate, selectedDate);
                  return (
                    <Pressable
                      key={idx}
                      onPress={() => setSelectedDate(dayDate)}
                      style={[
                        styles.calCell,
                        selected && { backgroundColor: colors.primary, borderRadius: 10 },
                      ]}>
                      <Text
                        style={[
                          TYPOGRAPHY.captionMedium,
                          {
                            color: selected ? colors.white : inMonth ? colors.text : colors.textMuted,
                            fontVariant: ['tabular-nums'],
                          },
                        ]}>
                        {format(dayDate, 'd')}
                      </Text>
                      {dayTasks.length > 0 ? (
                        <View
                          style={[
                            styles.calDot,
                            { backgroundColor: selected ? colors.white : hasOverdue ? colors.error : colors.primary },
                          ]}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </Card>

          <View>
            <View style={styles.agendaHeader}>
              <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>
                {format(selectedDate, 'EEE, MMM d')}
              </Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/task/create',
                    params: { dueDate: format(selectedDate, 'yyyy-MM-dd') },
                  } as never)
                }
                style={[styles.addDateBtn, { backgroundColor: colors.primarySoft }]}>
                <Plus size={14} color={colors.primary} />
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>Add Task</Text>
              </Pressable>
            </View>

            {tasksOnSelectedDate.length === 0 ? (
              <EmptyState
                icon={<CalendarIcon size={22} color={colors.primary} />}
                title="No deadlines on this date"
                description="Tap 'Add Task' above to schedule work for this day."
              />
            ) : (
              <Card noPadding>
                {tasksOnSelectedDate.map((task, idx) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    assignee={employeeById.get(task.assigneeId)}
                    project={projectById.get(task.projectId)}
                    onPress={() => router.push(`/task/${task.id}` as never)}
                    showDivider={idx < tasksOnSelectedDate.length - 1}
                  />
                ))}
              </Card>
            )}
          </View>
        </View>
      ) : null}

      {/* Filter & Sort Bottom Sheet */}
      <BottomSheetModal
        visible={filterSheetVisible}
        title="Filter & Sort Tasks"
        onClose={() => setFilterSheetVisible(false)}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 8 }]}>Scope</Text>
          <View style={[styles.chipWrap, { marginBottom: SPACING.lg }]}>
            {(['all', 'mine'] as const).map((sc) => {
              const active = scope === sc;
              return (
                <Pressable
                  key={sc}
                  onPress={() => setScope(sc)}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? colors.primary : colors.elevatedSurface, borderColor: active ? colors.primary : colors.border },
                  ]}>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.text }]}>
                    {sc === 'all' ? 'All Authorized' : 'My Tasks Only'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 8 }]}>Sort By</Text>
          <View style={[styles.chipWrap, { marginBottom: SPACING.lg }]}>
            {(['actionable', 'due', 'priority'] as const).map((s) => {
              const active = sortBy === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setSortBy(s)}
                  style={[
                    styles.chip,
                    { backgroundColor: active ? colors.primary : colors.elevatedSurface, borderColor: active ? colors.primary : colors.border },
                  ]}>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.text }]}>
                    {s === 'actionable' ? 'Action Urgency' : s === 'due' ? 'Due Date' : 'Priority'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 8 }]}>Status</Text>
          <View style={[styles.chipWrap, { marginBottom: SPACING.xl }]}>
            {(['all', 'todo', 'in_progress', 'blocked', 'in_review', 'rework_required', 'completed'] as const).map(
              (st) => {
                const active = statusFilter === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => setStatusFilter(st)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? colors.primary : colors.elevatedSurface, borderColor: active ? colors.primary : colors.border },
                    ]}>
                    <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.text }]}>
                      {st === 'all' ? 'All Statuses' : STATUS_LABELS[st]}
                    </Text>
                  </Pressable>
                );
              },
            )}
          </View>

          <PrimaryButton
            title="Reset Filters"
            variant="secondary"
            onPress={() => {
              setScope(defaultScope);
              setStatusFilter('all');
              setSortBy('actionable');
              setFilterSheetVisible(false);
            }}
          />
        </ScrollView>
      </BottomSheetModal>

      {/* Kanban Status Transition Modal */}
      <Modal
        visible={Boolean(moveTargetTask)}
        transparent
        animationType="fade"
        onRequestClose={() => setMoveTargetTask(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>
              Move {moveTargetTask?.code}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4, marginBottom: SPACING.md }]}>
              Select validated next state:
            </Text>

            <View style={[styles.chipWrap, { marginBottom: SPACING.md }]}>
              {(moveTargetTask ? ALLOWED_TRANSITIONS[moveTargetTask.status] ?? [] : []).map((st) => {
                const active = selectedNextStatus === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => setSelectedNextStatus(st)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.primary : colors.elevatedSurface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.text }]}>
                      {STATUS_LABELS[st]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {selectedNextStatus === 'blocked' ||
            selectedNextStatus === 'rework_required' ||
            moveTargetTask?.status === 'completed' ||
            moveTargetTask?.status === 'cancelled' ? (
              <TextInput
                value={reasonInput}
                onChangeText={setReasonInput}
                placeholder={
                  selectedNextStatus === 'rework_required'
                    ? 'Enter required review feedback...'
                    : 'Enter required reason...'
                }
                placeholderTextColor={colors.textMuted}
                multiline
                style={[
                  styles.reasonInput,
                  { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface },
                ]}
              />
            ) : null}

            <View style={styles.modalActions}>
              <PrimaryButton title="Cancel" variant="secondary" onPress={() => setMoveTargetTask(null)} style={{ flex: 1 }} />
              <PrimaryButton title="Confirm" onPress={handleConfirmMove} style={{ flex: 1 }} />
            </View>
          </Card>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const taskKey = (task: Task) => task.id;

const VirtualTaskList = React.memo(function VirtualTaskList({ tasks, renderTask }: {
  tasks: Task[];
  renderTask: (item: { item: Task }) => React.ReactElement;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await useAppStore.getState().hydrateFromBackend();
    } catch {
      useAppStore.setState({ persistenceWarning: 'Could not refresh tasks. Showing the last loaded list.' });
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <Card noPadding style={{ flex: 1, overflow: 'hidden' }}>
      <FlatList
        data={tasks}
        keyExtractor={taskKey}
        renderItem={renderTask}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={9}
        windowSize={7}
        maxToRenderPerBatch={8}
        refreshing={refreshing}
        onRefresh={isBackendApiEnabled() ? refresh : undefined}
      />
    </Card>
  );
});

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
    marginBottom: SPACING.md,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  activeFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    alignSelf: 'center',
    justifyContent: 'center',
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  kanbanContainer: {
    paddingBottom: 24,
    gap: SPACING.md,
  },
  kanbanCol: {
    width: 292,
    borderRadius: 14,
    borderWidth: 1,
    padding: SPACING.md,
    maxHeight: 540,
  },
  kanbanColHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  kanbanCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
  },
  movePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: SPACING.lg,
  },
  calDayLabel: {
    width: '14.28%',
    textAlign: 'center',
    marginBottom: 8,
  },
  calCell: {
    width: '14.28%',
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
  },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  addDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.full,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.screen,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  reasonInput: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: 10,
    minHeight: 76,
    textAlignVertical: 'top',
    marginBottom: SPACING.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
