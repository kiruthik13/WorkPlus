import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { CheckCircle2, Pause, Play, Plus, Send, Square } from 'lucide-react-native';
import {
  Card,
  ListRow,
  PrimaryButton,
  ProgressBar,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { CompactTaskRow, FocusStatStrip, FocusTaskCard } from '@/components/ui/V3Primitives';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { useDashboardIntelligence } from '@/features/intelligence/hooks/useIntelligence';
import { DailyBriefCard } from '@/features/intelligence/components/DailyBriefCard';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { getVisibleTasks } from '@/permissions/rbac';
import { isTaskDueToday } from '@/features/analytics/analyticsEngine';
import { groupTasksByActionability } from '@/features/tasks/taskGrouping';
import { Task } from '@/types/domain';
import { ICON_SIZES, SPACING, TYPOGRAPHY } from '@/theme/tokens';

function formatTimer(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function TeamMemberDashboardScreen() {
  const { colors } = useTheme();
  const { isDesktop } = useResponsiveLayout();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const activeTimer = useAppStore((s) => s.activeTimer);
  const startTimer = useAppStore((s) => s.startTimer);
  const pauseTimer = useAppStore((s) => s.pauseTimer);
  const resumeTimer = useAppStore((s) => s.resumeTimer);
  const stopAndLogTimer = useAppStore((s) => s.stopAndLogTimer);
  const transitionTaskStatus = useAppStore((s) => s.transitionTaskStatus);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!activeTimer?.isRunning) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeTimer?.isRunning]);

  const actor = employees.find((e) => e.id === activeUserId);
  const { data: intel } = useDashboardIntelligence();
  const myTeam = useMemo(() => teams.find((t) => t.id === actor?.teamId), [teams, actor?.teamId]);
  const visibleTasks = useMemo(
    () => (actor ? getVisibleTasks(actor, tasks, employees, teams).filter((t) => !t.isArchived) : []),
    [actor, tasks, employees, teams],
  );

  const myTasks = useMemo(
    () => visibleTasks.filter((t) => t.assigneeId === actor?.id || t.ownerId === actor?.id),
    [visibleTasks, actor?.id],
  );

  const grouped = useMemo(() => groupTasksByActionability(myTasks), [myTasks]);

  const focusSelection = useMemo((): { task: Task | undefined; reason: string } => {
    if (activeTimer?.taskId) {
      const timerTask = myTasks.find((t) => t.id === activeTimer.taskId);
      if (timerTask) {
        return { task: timerTask, reason: 'Active Focus · Timer Running' };
      }
    }
    if (grouped.needsAttention[0]) {
      return {
        task: grouped.needsAttention[0],
        reason:
          grouped.needsAttention[0].status === 'rework_required'
            ? 'Recommended · Rework Required'
            : 'Recommended · Blocked Item',
      };
    }
    const inProgToday = myTasks.find((t) => t.status === 'in_progress' && isTaskDueToday(t));
    if (inProgToday) {
      return { task: inProgToday, reason: 'Recommended · Due Today' };
    }
    if (grouped.overdue[0]) {
      return { task: grouped.overdue[0], reason: 'Recommended · Overdue Priority' };
    }
    const anyInProg = myTasks.find((t) => t.status === 'in_progress');
    if (anyInProg) {
      return { task: anyInProg, reason: 'Recommended · In Progress' };
    }
    const nextTodo = grouped.today[0] ?? grouped.upcoming[0];
    return { task: nextTodo, reason: 'Recommended · Next Up' };
  }, [activeTimer, myTasks, grouped]);

  const currentFocusTask = focusSelection.task;
  const focusId = currentFocusTask?.id;

  // Deduplicate all other dashboard lists against currentFocusTask
  const urgentTasks = useMemo(
    () => [...grouped.needsAttention, ...grouped.overdue].filter((t) => t.id !== focusId),
    [grouped.needsAttention, grouped.overdue, focusId],
  );
  const upcomingTasks = useMemo(
    () => [...grouped.today, ...grouped.upcoming].filter((t) => t.id !== focusId),
    [grouped.today, grouped.upcoming, focusId],
  );
  const awaitingReviewTasks = useMemo(
    () => grouped.awaitingReview.filter((t) => t.id !== focusId),
    [grouped.awaitingReview, focusId],
  );

  if (!actor) return null;

  const completedCount = grouped.completed.length;
  const totalAssigned = myTasks.length;
  const overallCompletionPct = totalAssigned > 0 ? Math.round((completedCount / totalAssigned) * 100) : 0;

  const timerSeconds = activeTimer
    ? activeTimer.accumulatedSeconds +
      (activeTimer.isRunning && activeTimer.startedAtMs ? Math.max(0, Math.floor((nowMs - activeTimer.startedAtMs) / 1000)) : 0)
    : 0;

  const handleContextualPrimaryAction = () => {
    if (!currentFocusTask) return;
    if (currentFocusTask.status === 'todo' || currentFocusTask.status === 'rework_required') {
      const res = transitionTaskStatus(currentFocusTask.id, 'in_progress');
      if (!res.ok) {
        showToast({ type: 'error', title: 'Action Blocked', message: res.error ?? 'Cannot start task.' });
        return;
      }
      showToast({ type: 'success', title: 'Task Started', message: `${currentFocusTask.code} is now In Progress.` });
      return;
    }

    if (currentFocusTask.status === 'in_progress') {
      const next = currentFocusTask.requiresReview ? 'in_review' : 'completed';
      const res = transitionTaskStatus(currentFocusTask.id, next);
      if (!res.ok) {
        showToast({ type: 'error', title: 'Cannot Submit', message: res.error ?? 'Check task status.' });
        return;
      }
      showToast({
        type: 'success',
        title: currentFocusTask.requiresReview ? 'Submitted for Review' : 'Task Completed',
        message: `${currentFocusTask.code} has been updated.`,
      });
    }
  };

  const focusSection = currentFocusTask ? (
    <View style={styles.section}>
      <SectionHeader title="Current Focus" />
      <FocusTaskCard
        task={currentFocusTask}
        projectName={projects.find((p) => p.id === currentFocusTask.projectId)?.name ?? 'Project'}
        reasonLabel={focusSelection.reason}
        timerFormatted={activeTimer?.taskId === currentFocusTask.id ? formatTimer(timerSeconds) : '00:00:00'}
        isTimerActive={activeTimer?.taskId === currentFocusTask.id && activeTimer.isRunning}
        onOpenTask={() => router.push(`/task/${currentFocusTask.id}` as never)}
        actions={
          <View style={styles.timerBtns}>
            {activeTimer?.taskId === currentFocusTask.id ? (
              <>
                {activeTimer.isRunning ? (
                  <PrimaryButton
                    title="Pause"
                    variant="secondary"
                    icon={<Pause size={15} color={colors.text} />}
                    onPress={pauseTimer}
                    style={{ flex: 1 }}
                  />
                ) : (
                  <PrimaryButton
                    title="Resume"
                    icon={<Play size={15} color={colors.white} />}
                    onPress={resumeTimer}
                    style={{ flex: 1 }}
                  />
                )}
                <PrimaryButton
                  title="Log & Stop"
                  variant="danger"
                  icon={<Square size={14} color={colors.white} />}
                  onPress={() => {
                    const res = stopAndLogTimer();
                    if (res.ok) {
                      showToast({ type: 'success', title: 'Work Logged', message: 'Timer session saved to task work logs.' });
                    }
                  }}
                  style={{ flex: 1 }}
                />
              </>
            ) : (
              <>
                <PrimaryButton
                  title="Start Timer"
                  icon={<Play size={15} color={colors.white} />}
                  onPress={() => startTimer(currentFocusTask.id)}
                  style={{ flex: 1 }}
                />
                {currentFocusTask.status === 'in_progress' ||
                currentFocusTask.status === 'todo' ||
                currentFocusTask.status === 'rework_required' ? (
                  <PrimaryButton
                    title={
                      currentFocusTask.status === 'in_progress'
                        ? currentFocusTask.requiresReview
                          ? 'Submit for Review'
                          : 'Complete'
                        : 'Start Work'
                    }
                    variant="secondary"
                    icon={<Send size={14} color={colors.primary} />}
                    onPress={handleContextualPrimaryAction}
                    style={{ flex: 1 }}
                  />
                ) : null}
              </>
            )}
          </View>
        }
      />
    </View>
  ) : null;

  const queueSections = (
    <View>
      {intel ? (
        <View style={{ marginBottom: SPACING.md }}>
          <DailyBriefCard brief={intel.dailyBrief} />
          <PrimaryButton
            title="Open Daily Focus Planner & EOD Summary"
            variant="secondary"
            onPress={() => router.push('/intelligence/focus' as never)}
          />
        </View>
      ) : null}
      {urgentTasks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Urgent Attention" subtitle="Overdue, blocked, or rework items" />
          <Card noPadding>
            {urgentTasks.map((t, idx) => (
              <CompactTaskRow
                key={t.id}
                task={t}
                project={projects.find((p) => p.id === t.projectId)}
                onPress={() => router.push(`/task/${t.id}` as never)}
                showDivider={idx < urgentTasks.length - 1}
              />
            ))}
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader
          title="Upcoming Queue"
          actionLabel="All Tasks"
          onAction={() => router.push('/(member)/my-tasks' as never)}
        />
        <Card noPadding>
          {upcomingTasks.slice(0, 5).map((t, idx, arr) => (
            <CompactTaskRow
              key={t.id}
              task={t}
              project={projects.find((p) => p.id === t.projectId)}
              onPress={() => router.push(`/task/${t.id}` as never)}
              showDivider={idx < arr.length - 1}
            />
          ))}
        </Card>
      </View>

      {awaitingReviewTasks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Awaiting Review" subtitle="Submitted for lead/manager approval" />
          <Card noPadding>
            {awaitingReviewTasks.map((t, idx) => (
              <CompactTaskRow
                key={t.id}
                task={t}
                project={projects.find((p) => p.id === t.projectId)}
                onPress={() => router.push(`/task/${t.id}` as never)}
                showDivider={idx < awaitingReviewTasks.length - 1}
              />
            ))}
          </Card>
        </View>
      ) : null}
    </View>
  );

  return (
    <ScreenContainer>
      <DashboardHeader
        title={`Hello, ${actor.name.split(' ')[0]}`}
        subtitle={`${format(new Date(), 'EEEE, MMM d')} · ${myTeam?.name ?? 'Focus Mode'}`}
        profileHref="/(member)/profile"
      />

      {/* Accurate Overall & Daily Summary */}
      <View style={styles.section}>
        <FocusStatStrip
          items={[
            { label: 'Due Today', value: grouped.today.length, tone: grouped.today.length > 0 ? 'primary' : 'neutral' },
            { label: 'Urgent', value: urgentTasks.length + (currentFocusTask && (currentFocusTask.status === 'blocked' || currentFocusTask.status === 'rework_required') ? 1 : 0), tone: urgentTasks.length > 0 ? 'error' : 'neutral' },
            { label: 'In Review', value: grouped.awaitingReview.length, tone: 'neutral' },
          ]}
        />
        <Card style={{ marginTop: SPACING.md }}>
          <View style={styles.summaryTop}>
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
              Overall Assigned Completion
            </Text>
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
              {completedCount}/{totalAssigned} closed ({overallCompletionPct}%)
            </Text>
          </View>
          <ProgressBar value={overallCompletionPct} color={colors.success} height={5} />
        </Card>
      </View>

      {isDesktop ? (
        <View style={styles.desktopCols}>
          <View style={{ flex: 1 }}>
            {focusSection}
            <PrimaryButton
              title="Create Individual Task"
              variant="secondary"
              icon={<Plus size={16} color={colors.primary} />}
              onPress={() => router.push('/(member)/create' as never)}
            />
          </View>
          <View style={{ flex: 1.25 }}>
            {queueSections}
            {completedCount > 0 ? (
              <Card noPadding>
                <ListRow
                  left={<CheckCircle2 size={ICON_SIZES.md} color={colors.success} />}
                  title="Completed History"
                  subtitle={`${completedCount} closed task(s)`}
                  onPress={() => router.push('/(member)/my-tasks' as never)}
                  showChevron
                />
              </Card>
            ) : null}
          </View>
        </View>
      ) : (
        <View>
          {focusSection}
          {queueSections}
          {completedCount > 0 ? (
            <View style={styles.section}>
              <Card noPadding>
                <ListRow
                  left={<CheckCircle2 size={ICON_SIZES.md} color={colors.success} />}
                  title="Completed History"
                  subtitle={`${completedCount} closed task(s)`}
                  onPress={() => router.push('/(member)/my-tasks' as never)}
                  showChevron
                />
              </Card>
            </View>
          ) : null}
          <PrimaryButton
            title="Create Individual Task"
            variant="secondary"
            icon={<Plus size={16} color={colors.primary} />}
            onPress={() => router.push('/(member)/create' as never)}
          />
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: SPACING.xxl },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  timerBtns: { flexDirection: 'row', gap: SPACING.sm },
  desktopCols: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.xxl },
});
