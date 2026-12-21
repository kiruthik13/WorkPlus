import { DeliveryOverview } from '@/components/charts/Charts';
import {
  DashboardSkeleton,
  Card,
  EmployeeListRow,
  EmptyState,
  ListRow,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  SegmentedControl,
} from '@/components/ui/Primitives';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import { BarChart3, CheckCircle2, Plus } from 'lucide-react-native';

import {
  ActionQueueRow,
  CompactTaskRow,
  FocusStatStrip,
  TeamCapacityRow,
} from '@/components/ui/V3Primitives';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { LiveWorkingNowCard } from '@/components/dashboard/LiveWorkingNowCard';
import { useDashboardIntelligence } from '@/features/intelligence/hooks/useIntelligence';
import { DeliveryPulseBar } from '@/features/intelligence/components/DeliveryPulseBar';
import { ActionCenterList } from '@/features/intelligence/components/ActionCenterList';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useAppStore } from '@/stores/useAppStore';
import { canReviewTask, isEmployeeInManagerScope, isTaskInManagerScope } from '@/permissions/rbac';
import { computeTeamWorkloads, isTaskOverdue } from '@/features/analytics/analyticsEngine';
import { groupTasksByActionability } from '@/features/tasks/taskGrouping';
import { formatHumanDate } from '@/utils/formatters';
import { ICON_SIZES, SPACING } from '@/theme/tokens';

export default function ManagerDashboardScreen() {
  const { colors } = useTheme();
  const { isDesktop } = useResponsiveLayout();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);

  const actor = employees.find((e) => e.id === activeUserId);
  const [mode, setMode] = useState<'management' | 'my_work'>('management');
  const { data: intel, loading: loadingInsights } = useDashboardIntelligence();

  const managedTeams = useMemo(
    () => (actor ? teams.filter((t) => actor.managedTeamIds.includes(t.id)) : []),
    [actor, teams],
  );
  const managedEmployees = useMemo(
    () => (actor ? employees.filter((e) => e.id !== actor.id && isEmployeeInManagerScope(actor, e, teams)) : []),
    [actor, employees, teams],
  );
  const managedTasks = useMemo(
    () => (actor ? tasks.filter((t) => !t.isArchived && isTaskInManagerScope(actor, t, employees, teams)) : []),
    [actor, tasks, employees, teams],
  );
  const myPersonalTasks = useMemo(
    () => (actor ? tasks.filter((t) => !t.isArchived && (t.assigneeId === actor.id || t.ownerId === actor.id)) : []),
    [actor, tasks],
  );

  // Deduplicated My Work sections: CTO-assigned active tasks are separated from other active tasks,
  // and completed tasks are excluded from active priorities.
  const myActiveTasks = useMemo(
    () => myPersonalTasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled'),
    [myPersonalTasks],
  );
  const ctoAssignedActive = useMemo(
    () => myActiveTasks.filter((t) => t.creatorId === 'emp-cto-1'),
    [myActiveTasks],
  );
  const ctoIds = useMemo(() => new Set(ctoAssignedActive.map((t) => t.id)), [ctoAssignedActive]);
  const otherMyActive = useMemo(
    () => myActiveTasks.filter((t) => !ctoIds.has(t.id)),
    [myActiveTasks, ctoIds],
  );
  const groupedOtherActive = useMemo(() => groupTasksByActionability(otherMyActive), [otherMyActive]);
  const myCompletedCount = myPersonalTasks.filter((t) => t.status === 'completed').length;

  const pendingReviews = useMemo(
    () => (actor ? tasks.filter((t) => !t.isArchived && t.status === 'in_review' && canReviewTask(actor, t, employees, teams)) : []),
    [actor, tasks, employees, teams],
  );
  const teamWorkloads = useMemo(
    () => computeTeamWorkloads(managedTeams, employees, tasks),
    [managedTeams, employees, tasks],
  );

  if (!actor) return null;

  const blockerTasks = managedTasks.filter((t) => t.status === 'blocked');
  const overdueTasks = managedTasks.filter((t) => isTaskOverdue(t));

  const actionCenterSection = (
    <View style={styles.section}>
      <SectionHeader
        title="Management Action Center"
        subtitle="Reviews, blockers, and overdue deliverables in your teams"
      />
      {pendingReviews.length === 0 && blockerTasks.length === 0 && overdueTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={22} color={colors.success} />}
          title="No Urgent Escalations"
          description="All managed teams are operating without pending reviews or blockers."
        />
      ) : (
        <Card noPadding>
          {pendingReviews.slice(0, 3).map((t, idx) => {
            const sub = employees.find((e) => e.id === t.assigneeId);
            return (
              <ActionQueueRow
                key={t.id}
                code={t.code}
                title={t.title}
                reason={`Review requested by ${sub?.name ?? 'Team member'} · Due ${formatHumanDate(t.dueDate)}`}
                tone="info"
                rightLabel="In Review"
                onPress={() => router.push(`/task/${t.id}` as never)}
                showDivider={idx < Math.min(3, pendingReviews.length) - 1 || blockerTasks.length > 0 || overdueTasks.length > 0}
              />
            );
          })}
          {blockerTasks.slice(0, 3).map((t, idx) => (
            <ActionQueueRow
              key={t.id}
              code={t.code}
              title={t.title}
              reason={t.blockerReason ?? 'Blocked waiting on dependency'}
              tone="error"
              rightLabel="Blocked"
              onPress={() => router.push(`/task/${t.id}` as never)}
              showDivider={idx < Math.min(3, blockerTasks.length) - 1 || overdueTasks.length > 0}
            />
          ))}
          {overdueTasks.slice(0, 2).map((t, idx, arr) => (
            <ActionQueueRow
              key={t.id}
              code={t.code}
              title={t.title}
              reason={`Overdue (was due ${formatHumanDate(t.dueDate)})`}
              tone="warning"
              rightLabel="Overdue"
              onPress={() => router.push(`/task/${t.id}` as never)}
              showDivider={idx < arr.length - 1}
            />
          ))}
        </Card>
      )}
    </View>
  );

  const teamCapacitySection = (
    <View style={styles.section}>
      <SectionHeader
        title="Managed Team Capacity"
        subtitle="Weekly allocated effort vs. available team capacity"
        actionLabel="All Teams"
        onAction={() => router.push('/(manager)/teams' as never)}
      />
      <Card noPadding>
        {teamWorkloads.map(({ team, memberCount, avgUtilizationPct, activeTasksCount, overallocatedCount }, idx, arr) => {
          const lead = employees.find((e) => e.id === team.leadId);
          return (
            <TeamCapacityRow
              key={team.id}
              teamName={team.name}
              leadName={lead?.name ?? 'Unassigned'}
              memberCount={memberCount}
              activeTasksCount={activeTasksCount}
              utilizationPct={avgUtilizationPct}
              isOverallocated={overallocatedCount > 0}
              onPress={() => router.push(`/team/${team.id}` as never)}
              showDivider={idx < arr.length - 1}
            />
          );
        })}
      </Card>
    </View>
  );

  const keyReportsSection = (
    <View style={styles.section}>
      <SectionHeader title="Direct & Team Reports" />
      <Card noPadding>
        {managedEmployees.slice(0, 4).map((emp, idx, arr) => (
          <EmployeeListRow
            key={emp.id}
            employee={emp}
            onPress={() => router.push(`/employee/${emp.id}` as never)}
            showDivider={idx < arr.length - 1}
          />
        ))}
      </Card>
    </View>
  );

  return (
    <ScreenContainer>
      <DashboardHeader
        dashboard
        title="Management Hub"
        subtitle={`${format(new Date(), 'EEEE, MMM d')} · ${actor.name}`}
        profileHref="/(manager)/profile"
      />
      <View style={{ marginBottom: 16 }}><DeliveryOverview tasks={mode === 'management' ? managedTasks : myPersonalTasks} compact /></View>

      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[
          { value: 'management', label: 'Management' },
          { value: 'my_work', label: `My Work (${myActiveTasks.length})` },
        ]}
      />

      {mode === 'management' ? (
        <View style={{ marginTop: SPACING.xxl }}>
          <View style={styles.section}>
            <FocusStatStrip
              items={[
                { label: 'Reviews', value: pendingReviews.length, tone: pendingReviews.length > 0 ? 'primary' : 'neutral' },
                { label: 'Blockers', value: blockerTasks.length, tone: blockerTasks.length > 0 ? 'error' : 'neutral' },
                { label: 'Overdue', value: overdueTasks.length, tone: overdueTasks.length > 0 ? 'warning' : 'neutral' },
                { label: 'Teams', value: managedTeams.length, onPress: () => router.push('/(manager)/teams' as never) },
              ]}
            />
          </View>

          {isDesktop ? (
            <View style={styles.desktopCols}>
              <View style={{ flex: 1.35 }}>
                {actionCenterSection}
                {teamCapacitySection}
              </View>
              <View style={{ flex: 1 }}>
                {keyReportsSection}
                <Card noPadding>
                  <ListRow
                    left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                    title="Projects & Members"
                    subtitle="Create projects & assign multiple Team Leads / Members"
                    onPress={() => router.push('/project/manage' as never)}
                    showChevron
                    showDivider
                  />
                  <ListRow
                    left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                    title="What-If Assignment Simulator"
                    subtitle="Compare team capacity & skill match before assigning"
                    onPress={() => router.push('/intelligence/simulator' as never)}
                    showChevron
                    showDivider
                  />
                  <ListRow
                    left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                    title="Task Handover Assistant"
                    subtitle="Preview active tasks & replacements before transfers"
                    onPress={() => router.push('/intelligence/handover' as never)}
                    showChevron
                    showDivider
                  />
                  <ListRow
                    left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                    title="Company-Wide Overview (Read-Only)"
                    subtitle="View cross-org delivery metrics & reports"
                    onPress={() => router.push('/(manager)/reports' as never)}
                    showChevron
                  />
                </Card>
              </View>
            </View>
          ) : (
            <View>
              {loadingInsights && !intel ? <DashboardSkeleton /> : intel ? (
                <View style={{ marginBottom: SPACING.md }}>
                  <DeliveryPulseBar pulse={intel.deliveryPulse} title="Team Delivery Pulse" />
                  <SectionHeader
                    title="Your Next Decisions"
                    actionLabel="All Insights"
                    onAction={() => router.push('/intelligence/actions' as never)}
                  />
                  <ActionCenterList actions={intel.topActions} limit={3} />
                </View>
              ) : null}
              {actionCenterSection}
              <LiveWorkingNowCard title="Live Working Now" />
              {teamCapacitySection}
              {keyReportsSection}
              <Card noPadding>
                <ListRow
                  left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                  title="Projects & Members"
                  subtitle="Create projects & assign multiple Team Leads / Members"
                  onPress={() => router.push('/project/manage' as never)}
                  showChevron
                  showDivider
                />
                <ListRow
                  left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                  title="What-If Assignment Simulator"
                  subtitle="Compare team capacity & skill match before assigning"
                  onPress={() => router.push('/intelligence/simulator' as never)}
                  showChevron
                  showDivider
                />
                <ListRow
                  left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                  title="Task Handover Assistant"
                  subtitle="Preview active tasks & replacements before transfers"
                  onPress={() => router.push('/intelligence/handover' as never)}
                  showChevron
                  showDivider
                />
                <ListRow
                  left={<BarChart3 size={ICON_SIZES.md} color={colors.primary} />}
                  title="Company-Wide Overview (Read-Only)"
                  subtitle="Cross-org delivery metrics & reports"
                  onPress={() => router.push('/(manager)/reports' as never)}
                  showChevron
                />
              </Card>
            </View>
          )}
        </View>
      ) : (
        <View style={{ marginTop: SPACING.xxl }}>
          {ctoAssignedActive.length > 0 ? (
            <View style={styles.section}>
              <SectionHeader title="Assigned by CTO" subtitle="Strategic initiatives you own" />
              <Card noPadding>
                {ctoAssignedActive.map((t, idx, arr) => (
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
          ) : null}

          {[...groupedOtherActive.needsAttention, ...groupedOtherActive.overdue].length > 0 ? (
            <View style={styles.section}>
              <SectionHeader title="Needs Attention" subtitle="Blocked, rework, or overdue items" />
              <Card noPadding>
                {[...groupedOtherActive.needsAttention, ...groupedOtherActive.overdue].map((t, idx, arr) => (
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
          ) : null}

          <View style={styles.section}>
            <SectionHeader
              title="Current & Upcoming Work"
              actionLabel="Full List"
              onAction={() => router.push('/(manager)/my-work' as never)}
            />
            {[...groupedOtherActive.today, ...groupedOtherActive.upcoming].length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 size={22} color={colors.success} />}
                title="All Personal Tasks Clear"
                description="Create a new individual or delegated task when ready."
              />
            ) : (
              <Card noPadding>
                {[...groupedOtherActive.today, ...groupedOtherActive.upcoming].slice(0, 6).map((t, idx, arr) => (
                  <CompactTaskRow
                    key={t.id}
                    task={t}
                    project={projects.find((p) => p.id === t.projectId)}
                    onPress={() => router.push(`/task/${t.id}` as never)}
                    showDivider={idx < arr.length - 1}
                  />
                ))}
              </Card>
            )}
          </View>

          {myCompletedCount > 0 ? (
            <View style={styles.section}>
              <Card noPadding>
                <ListRow
                  left={<CheckCircle2 size={ICON_SIZES.md} color={colors.success} />}
                  title="Completed History"
                  subtitle={`${myCompletedCount} completed task(s) in My Work`}
                  onPress={() => router.push('/(manager)/my-work' as never)}
                  showChevron
                />
              </Card>
            </View>
          ) : null}

          <PrimaryButton
            title="Create Individual or Delegated Task"
            variant="secondary"
            icon={<Plus size={16} color={colors.primary} />}
            onPress={() => router.push('/task/create' as never)}
          />
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: SPACING.xxl,
  },
  desktopCols: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xxl,
  },
});
