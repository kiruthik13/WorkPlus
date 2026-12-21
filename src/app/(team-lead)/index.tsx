import { DeliveryOverview } from '@/components/charts/Charts';
import {
  AttentionRow,
  Card,
  DashboardSkeleton,
  EmptyState,
  KpiGroup,
  PrimaryButton,
  ProjectProgressRow,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { FocusTaskCard } from '@/components/ui/V3Primitives';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { Briefcase, Pause, Play, Plus, Send, Square, UserPlus } from 'lucide-react-native';

import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { LiveWorkingNowCard } from '@/components/dashboard/LiveWorkingNowCard';
import { TaskCard } from '@/components/tasks/TaskCard';
import { useDashboardIntelligence } from '@/features/intelligence/hooks/useIntelligence';
import { DeliveryPulseBar } from '@/features/intelligence/components/DeliveryPulseBar';
import { DailyBriefCard } from '@/features/intelligence/components/DailyBriefCard';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { canReviewTask, getVisibleTasks } from '@/permissions/rbac';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { isTaskOverdue } from '@/features/analytics/analyticsEngine';
import { SPACING } from '@/theme/tokens';

function formatTimer(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function TeamLeadDashboardScreen() {
  const { colors } = useTheme();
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
  const { data: intel, loading: loadingInsights } = useDashboardIntelligence();
  const myTeam = useMemo(() => teams.find((t) => t.id === actor?.teamId), [teams, actor?.teamId]);
  const teamMembers = useMemo(
    () => employees.filter((e) => e.teamId === actor?.teamId && e.isActive),
    [employees, actor?.teamId],
  );
  const visibleTasks = useMemo(
    () => (actor ? getVisibleTasks(actor, tasks, employees, teams).filter((t) => !t.isArchived) : []),
    [actor, tasks, employees, teams],
  );

  const myIndividualTasks = useMemo(
    () =>
      visibleTasks.filter(
        (t) =>
          (t.assigneeId === actor?.id || t.ownerId === actor?.id) &&
          t.status !== 'completed' &&
          t.status !== 'cancelled',
      ),
    [visibleTasks, actor?.id],
  );
  const myFocusSelection = useMemo(() => {
    if (activeTimer?.taskId) {
      const timerTask = visibleTasks.find((t) => t.id === activeTimer.taskId);
      if (timerTask) return { task: timerTask, reason: 'Active Focus · Timer Running' };
    }
    const assignedToMe = myIndividualTasks.filter((t) => t.assigneeId === actor?.id);
    const rework = assignedToMe.find((t) => t.status === 'rework_required');
    if (rework) return { task: rework, reason: 'Recommended · Rework Required' };
    const inProg = assignedToMe.find((t) => t.status === 'in_progress');
    if (inProg) return { task: inProg, reason: 'Active · In Progress' };
    const todo = assignedToMe.find((t) => t.status === 'todo');
    if (todo) return { task: todo, reason: 'Next Up · Assigned to You' };
    return { task: myIndividualTasks[0], reason: 'Lead Task' };
  }, [activeTimer, myIndividualTasks, visibleTasks, actor?.id]);
  const currentFocusTask = myFocusSelection.task;
  const remainingMyTasks = useMemo(
    () => myIndividualTasks.filter((t) => t.id !== currentFocusTask?.id),
    [myIndividualTasks, currentFocusTask?.id],
  );
  const timerSeconds = activeTimer
    ? activeTimer.accumulatedSeconds +
      (activeTimer.isRunning && activeTimer.startedAtMs
        ? Math.max(0, Math.floor((nowMs - activeTimer.startedAtMs) / 1000))
        : 0)
    : 0;
  const awaitingReview = useMemo(
    () => (actor ? visibleTasks.filter((t) => t.status === 'in_review' && canReviewTask(actor, t, employees, teams)) : []),
    [actor, visibleTasks, employees, teams],
  );
  const blockedTasks = useMemo(() => visibleTasks.filter((t) => t.status === 'blocked'), [visibleTasks]);
  const overdueTasks = useMemo(() => visibleTasks.filter((t) => isTaskOverdue(t)), [visibleTasks]);

  if (!actor) return null;

  const activeTeamTasksCount = visibleTasks.filter((t) => t.status !== 'completed').length;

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

  return (
    <ScreenContainer>
      <DashboardHeader
        dashboard
        title={`Hi, ${actor.name.split(' ')[0]}`}
        subtitle={`${format(new Date(), 'EEEE, MMM d')} • ${myTeam?.name ?? 'Team Lead'}`}
      />
      <View style={{ marginBottom: 16 }}><DeliveryOverview tasks={visibleTasks} compact /></View>

      <View style={styles.section}>
        <KpiGroup
          items={[
            {
              label: 'Active Team Tasks',
              value: activeTeamTasksCount,
              sub: `${teamMembers.length} team members`,
              onPress: () => router.push('/(team-lead)/tasks' as never),
            },
            {
              label: 'Awaiting Review',
              value: awaitingReview.length,
              sub: 'Ready for sign-off',
              tone: awaitingReview.length > 0 ? 'primary' : 'neutral',
              onPress: () => router.push('/(team-lead)/reviews' as never),
            },
            {
              label: 'Blocked',
              value: blockedTasks.length,
              sub: 'Needs unblocking',
              tone: blockedTasks.length > 0 ? 'error' : 'neutral',
            },
            {
              label: 'Overdue',
              value: overdueTasks.length,
              sub: 'Past due date',
              tone: overdueTasks.length > 0 ? 'warning' : 'neutral',
            },
          ]}
        />
      </View>

      {/* Quick Actions — always visible regardless of intelligence load state */}
      <View style={styles.section}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton
            title="Add Team Member"
            icon={<UserPlus size={16} color={colors.white} />}
            onPress={() => router.push('/admin/provision' as never)}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            title="Project Members"
            variant="secondary"
            onPress={() => router.push('/project/manage' as never)}
            style={{ flex: 1 }}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <PrimaryButton
            title="Review Insights"
            variant="secondary"
            onPress={() => router.push('/intelligence/reviews' as never)}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            title="What-If Assign"
            variant="secondary"
            onPress={() => router.push('/intelligence/simulator' as never)}
            style={{ flex: 1 }}
          />
        </View>
      </View>

      {loadingInsights && !intel ? <DashboardSkeleton /> : intel ? (
        <View style={styles.section}>
          <DeliveryPulseBar pulse={intel.deliveryPulse} title="Team Execution Pulse" />
          <DailyBriefCard brief={intel.dailyBrief} />
        </View>
      ) : null}

      {/* Team Lead Active Focus Card (Start / Timer / Complete own assigned work) */}
      {currentFocusTask ? (
        <View style={styles.section}>
          <SectionHeader title="My Active Focus" />
          <FocusTaskCard
            task={currentFocusTask}
            projectName={projects.find((p) => p.id === currentFocusTask.projectId)?.name ?? 'Project'}
            reasonLabel={myFocusSelection.reason}
            timerFormatted={
              activeTimer?.taskId === currentFocusTask.id ? formatTimer(timerSeconds) : '00:00:00'
            }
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
                          showToast({
                            type: 'success',
                            title: 'Work Logged',
                            message: 'Timer session saved to task work logs.',
                          });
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
      ) : null}

      {/* Priority Review Queue */}
      {awaitingReview.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Priority Reviews"
            actionLabel="View All"
            onAction={() => router.push('/(team-lead)/reviews' as never)}
          />
          <Card noPadding>
            {awaitingReview.slice(0, 3).map((t, idx, arr) => {
              const submitter = employees.find((e) => e.id === t.assigneeId);
              return (
                <AttentionRow
                  key={t.id}
                  code={t.code}
                  title={t.title}
                  subtitle={`Submitted by ${submitter?.name ?? 'Member'}`}
                  tone="info"
                  onPress={() => router.push('/(team-lead)/reviews' as never)}
                  showDivider={idx < arr.length - 1}
                />
              );
            })}
          </Card>
        </View>
      ) : null}

      {/* Blockers Requiring Action */}
      {blockedTasks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Blockers Requiring Action" />
          <Card noPadding>
            {blockedTasks.slice(0, 3).map((t, idx, arr) => (
              <AttentionRow
                key={t.id}
                code={t.code}
                title={t.title}
                subtitle={t.blockerReason ?? 'Blocked'}
                tone="error"
                onPress={() => router.push(`/task/${t.id}` as never)}
                showDivider={idx < arr.length - 1}
              />
            ))}
          </Card>
        </View>
      ) : null}

      {/* Member Workload Summary */}
      <LiveWorkingNowCard title="Team Working Now" />

      <View style={styles.section}>
        <SectionHeader
          title="Member Workload"
          actionLabel="Team View"
          onAction={() => router.push('/(team-lead)/team' as never)}
        />
        <Card noPadding>
          {teamMembers.map((m, idx, arr) => {
            const w = calculateEmployeeWorkload(m, tasks);
            return (
              <ProjectProgressRow
                key={m.id}
                name={m.name}
                meta={`${w.activeTaskCount} active • ${w.remainingCapacityHours}h free`}
                percentage={w.utilizationPct}
                color={w.isOverallocated ? colors.error : w.utilizationPct > 80 ? colors.warning : colors.primary}
                showDivider={idx < arr.length - 1}
                onPress={() => router.push(`/employee/${m.id}` as never)}
              />
            );
          })}
        </Card>
      </View>

      {/* Individual Work */}
      <View style={styles.section}>
        <SectionHeader
          title="My Lead Tasks"
          actionLabel="All Tasks"
          onAction={() => router.push('/(team-lead)/tasks' as never)}
        />
        {remainingMyTasks.length === 0 ? (
          <EmptyState
            icon={<Briefcase size={22} color={colors.primary} />}
            title={currentFocusTask ? 'No Other Lead Tasks' : 'No Personal Tasks Yet'}
            description="Add your own work or open My Active Focus above to log hours and submit progress."
          />
        ) : (
          <Card noPadding>
            {remainingMyTasks.slice(0, 4).map((t, idx, arr) => (
              <TaskCard
                key={t.id}
                task={t}
                assignee={actor}
                project={projects.find((p) => p.id === t.projectId)}
                onPress={() => router.push(`/task/${t.id}` as never)}
                showDivider={idx < arr.length - 1}
              />
            ))}
          </Card>
        )}
      </View>

      <PrimaryButton
        title="Add / Assign Team Task"
        icon={<Plus size={16} color={colors.white} />}
        onPress={() => router.push('/task/create' as never)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: SPACING.xxl,
  },
  timerBtns: {
    flexDirection: 'row',
    gap: 10,
  },
});
