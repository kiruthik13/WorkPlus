import { DeliveryOverview } from '@/components/charts/Charts';
import {
  DashboardSkeleton,
  AttentionRow,
  Card,
  KpiGroup,
  PrimaryButton,
  ProjectProgressRow,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { Plus, UserPlus } from 'lucide-react-native';

import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { TaskCard } from '@/components/tasks/TaskCard';
import { useDashboardIntelligence } from '@/features/intelligence/hooks/useIntelligence';
import { DeliveryPulseBar } from '@/features/intelligence/components/DeliveryPulseBar';
import { DailyBriefCard } from '@/features/intelligence/components/DailyBriefCard';
import { useTheme } from '@/hooks/useTheme';
import { useAppStore } from '@/stores/useAppStore';
import { canReviewTask, getVisibleTasks } from '@/permissions/rbac';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { isTaskOverdue } from '@/features/analytics/analyticsEngine';
import { SPACING } from '@/theme/tokens';

export default function TeamLeadDashboardScreen() {
  const { colors } = useTheme();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);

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
    () => visibleTasks.filter((t) => (t.assigneeId === actor?.id || t.ownerId === actor?.id) && t.status !== 'completed'),
    [visibleTasks, actor?.id],
  );
  const awaitingReview = useMemo(
    () => (actor ? visibleTasks.filter((t) => t.status === 'in_review' && canReviewTask(actor, t, employees, teams)) : []),
    [actor, visibleTasks, employees, teams],
  );
  const blockedTasks = useMemo(() => visibleTasks.filter((t) => t.status === 'blocked'), [visibleTasks]);
  const overdueTasks = useMemo(() => visibleTasks.filter((t) => isTaskOverdue(t)), [visibleTasks]);

  if (!actor) return null;

  const activeTeamTasksCount = visibleTasks.filter((t) => t.status !== 'completed').length;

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

      {loadingInsights && !intel ? <DashboardSkeleton /> : intel ? (
        <View style={styles.section}>
          <DeliveryPulseBar pulse={intel.deliveryPulse} title="Team Execution Pulse" />
          <DailyBriefCard brief={intel.dailyBrief} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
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
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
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
        <Card noPadding>
          {myIndividualTasks.slice(0, 3).map((t, idx, arr) => (
            <TaskCard
              key={t.id}
              task={t}
              assignee={actor}
              project={projects.find((p) => p.id === t.projectId)}
              onPress={() => router.push(`/task/${t.id}` as never)}
              showDivider={idx < Math.min(3, myIndividualTasks.length) - 1}
            />
          ))}
        </Card>
      </View>

      <PrimaryButton
        title="Assign Team Task"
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
});
