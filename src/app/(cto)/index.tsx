import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import {
  DashboardSkeleton,
  AttentionRow,
  Avatar,
  StatusBadge,
  PriorityBadge,
  BottomSheetModal,
  Card,
  ListRow,
  PrimaryButton,
  ProjectProgressRow,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import {
  Flag,
  Briefcase,
  Ban,
  FolderKanban,
  Layers,
  ShieldCheck,
  UserPlus,
  ChevronRight,
} from 'lucide-react-native';

import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { LiveWorkingNowCard } from '@/components/dashboard/LiveWorkingNowCard';
import { WorkPulseLogo } from '@/components/brand/WorkPulseLogo';
import { formatHumanDate } from '@/utils/formatters';
import { DeliveryOverview } from '@/components/charts/Charts';
import { useDashboardIntelligence } from '@/features/intelligence/hooks/useIntelligence';
import { DeliveryPulseBar } from '@/features/intelligence/components/DeliveryPulseBar';
import { ActionCenterList } from '@/features/intelligence/components/ActionCenterList';
import { DailyBriefCard } from '@/features/intelligence/components/DailyBriefCard';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useAppStore } from '@/stores/useAppStore';
import {
  computeAnalyticsSnapshot,
  computeProjectHealth,
  computeTeamWorkloads,
  isTaskOverdue,
} from '@/features/analytics/analyticsEngine';
import { StrategicApproval } from '@/types/domain';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function CTODashboardScreen() {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const { showToast } = useFeedback();
  const { isDesktop } = useResponsiveLayout();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const strategicApprovals = useAppStore((s) => s.strategicApprovals);
  const decideStrategicApproval = useAppStore((s) => s.decideStrategicApproval);

  const [selectedApproval, setSelectedApproval] = useState<StrategicApproval | null>(null);
  const { data: intel, loading: loadingInsights } = useDashboardIntelligence();

  const actor = employees.find((e) => e.id === activeUserId);
  const managers = useMemo(() => employees.filter((e) => e.role === 'manager' && e.isActive), [employees]);
  const snapshot = useMemo(() => computeAnalyticsSnapshot(tasks, employees), [tasks, employees]);
  const projectHealth = useMemo(() => computeProjectHealth(projects, tasks), [projects, tasks]);
  const teamWorkloads = useMemo(() => computeTeamWorkloads(teams, employees, tasks), [teams, employees, tasks]);

  const criticalAttentionTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.isArchived && (t.status === 'blocked' || (isTaskOverdue(t) && t.priority === 'critical')))
        .slice(0, 4),
    [tasks],
  );

  const ctoIndividualCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.isArchived &&
          t.status !== 'completed' &&
          (t.assigneeId === actor?.id || t.creatorId === actor?.id) &&
          (t.category === 'individual' || t.category === 'parent'),
      ).length,
    [tasks, actor?.id],
  );

  const upcomingMilestones = useMemo(
    () =>
      projects
        .flatMap((p) =>
          p.milestones.filter((m) => !m.completed).map((m) => ({ ...m, projectName: p.name })),
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 4),
    [projects],
  );

  const pendingApprovals = strategicApprovals.filter((a) => a.status === 'pending');

  if (!actor) return null;

  const activeProjectsCount = projects.filter((p) => p.status !== 'completed').length;
  const atRiskProjectsCount = projectHealth.filter((p) => p.healthLabel !== 'Healthy').length;

  const deliverySection = (
    <View style={styles.sectionBlock}>
      <SectionHeader
        title="Project Delivery Health"
        subtitle="Completion progress across active initiatives"
        actionLabel="Full Analytics"
        onAction={() => router.push('/(cto)/reports' as never)}
      />
      <Card noPadding>
        {projectHealth.slice(0, 5).map((item, idx, arr) => (
          <ProjectProgressRow
            key={item.project.id}
            name={item.project.name}
            meta={`${item.completedTasks}/${item.totalTasks} tasks • ${item.overdueTasks} overdue • ${item.healthLabel}`}
            percentage={item.completionPct}
            color={
              item.healthLabel === 'Healthy'
                ? colors.success
                : item.healthLabel === 'At Risk'
                  ? colors.warning
                  : colors.error
            }
            showDivider={idx < arr.length - 1}
            onPress={() => router.push('/(cto)/reports' as never)}
          />
        ))}
      </Card>
    </View>
  );

  const capacitySection = (
    <View style={styles.sectionBlock}>
      <SectionHeader
        title="Team Capacity"
        subtitle="Allocated remaining hours vs. weekly capacity"
        actionLabel="All Teams"
        onAction={() => router.push('/(cto)/teams' as never)}
      />
      <Card noPadding>
        {teamWorkloads.map(({ team, avgUtilizationPct, overallocatedCount, activeTasksCount }, idx, arr) => (
          <ProjectProgressRow
            key={team.id}
            name={team.name}
            meta={`${activeTasksCount} active tasks${overallocatedCount > 0 ? ` • ${overallocatedCount} overallocated` : ''}`}
            percentage={avgUtilizationPct}
            color={avgUtilizationPct > 95 ? colors.error : avgUtilizationPct > 80 ? colors.warning : colors.primary}
            showDivider={idx < arr.length - 1}
            onPress={() => router.push(`/team/${team.id}` as never)}
          />
        ))}
      </Card>
    </View>
  );

  const attentionSection = pendingApprovals.length > 0 && (
    <View style={styles.sectionBlock}>
      <SectionHeader
        title="Strategic approvals"
        subtitle="Pending your decision"
        actionLabel="All Tasks"
        onAction={() => router.push('/(cto)/tasks' as never)}
      />
      <Card noPadding>
        {pendingApprovals.map((sa, idx) => (
          <AttentionRow
            key={sa.id}
            code="APPROVAL"
            title={sa.title}
            subtitle={`${sa.impact.toUpperCase()} impact • Tap to review`}
            tone="info"
            onPress={() => setSelectedApproval(sa)}
            showDivider={idx < pendingApprovals.length - 1}
          />
        ))}
      </Card>
    </View>
  );

  const milestonesSection = (
    <View style={styles.sectionBlock}>
      <SectionHeader title="Upcoming Milestones" />
      <Card noPadding>
        {upcomingMilestones.map((m, idx) => (
          <ListRow
            key={m.id}
            left={<Layers size={ICON_SIZES.sm} color={colors.primary} />}
            title={m.title}
            subtitle={m.projectName}
            right={
              <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
                {m.dueDate}
              </Text>
            }
            showDivider={idx < upcomingMilestones.length - 1}
          />
        ))}
      </Card>
    </View>
  );

  const myWorkSection = (
    <Card noPadding>
      <ListRow
        left={
          <View style={[styles.kpiIconBox, { backgroundColor: colors.primarySoft }]}>
            <FolderKanban size={ICON_SIZES.sm} color={colors.primary} />
          </View>
        }
        title="Projects & Members"
        subtitle="Create projects & assign multiple Team Leads / Members"
        onPress={() => router.push('/project/manage' as never)}
        showChevron
        showDivider
      />
      <ListRow
        left={
          <View style={[styles.kpiIconBox, { backgroundColor: colors.primarySoft }]}>
            <UserPlus size={ICON_SIZES.sm} color={colors.primary} />
          </View>
        }
        title="Add Manager"
        subtitle="Onboard a Manager with 8-digit Work ID (Bio ID)"
        onPress={() => router.push('/admin/provision' as never)}
        showChevron
        showDivider
      />
      <ListRow
        left={
          <View style={[styles.kpiIconBox, { backgroundColor: colors.primarySoft }]}>
            <ShieldCheck size={ICON_SIZES.sm} color={colors.primary} />
          </View>
        }
        title="Enterprise Administration"
        subtitle="Directory, audit logs & company settings"
        onPress={() => router.push('/admin' as never)}
        showChevron
        showDivider
      />
      <ListRow
        left={
          <View style={[styles.kpiIconBox, { backgroundColor: colors.primarySoft }]}>
            <Briefcase size={ICON_SIZES.sm} color={colors.primary} />
          </View>
        }
        title="Executive My Work"
        subtitle={`${ctoIndividualCount} active initiative(s) assigned to you`}
        onPress={() => router.push('/(cto)/tasks' as never)}
        showChevron
      />
    </Card>
  );

  return (
    <ScreenContainer>
      <DashboardHeader
        dashboard
        title="Executive Overview"
        subtitle={`${format(new Date(), 'EEEE, MMM d')} • ${actor.name}`}
        profileHref="/(cto)/profile"
      />

      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 14, marginBottom: 18 }}>
        <View style={isDesktop ? { flex: 1.65 } : undefined}>
          <DeliveryOverview tasks={tasks} compact={!isDesktop} />
        </View>
        <View style={{ gap: 12, ...(isDesktop ? { flex: 1 } : {}) }}>
          {isDesktop && (
            <Card onPress={() => router.push('/(cto)/reports')} style={{ flexGrow: 1, overflow: 'hidden', justifyContent: 'center', backgroundColor: colors.primarySoft, borderColor: colors.primarySoft, padding: 22 }}>
              <LinearGradient pointerEvents="none"
                colors={isDark ? ['#30241C', '#472813', '#733406'] : ['#FFF8F2', '#FFE8D3', '#FFC18D']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.9 }} style={StyleSheet.absoluteFill} />
              <Animated.View entering={reduced ? undefined : FadeInRight.duration(420)} pointerEvents="none" style={{ position: 'absolute', right: -30, top: '24%' }}>
                <View style={{ transform: [{ rotate: '-7deg' }] }}>
                  <WorkPulseLogo size={116} showWordmark={false} />
                </View>
              </Animated.View>
              <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>Active projects</Text>
              <Text style={{ fontSize: 50, letterSpacing: -2, fontWeight: '800', color: colors.text, marginTop: 10 }}>{String(activeProjectsCount).padStart(2, '0')}</Text>
              <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>{atRiskProjectsCount} at risk</Text>
              <View style={{ flexDirection: 'row', marginTop: 16, gap: 5 }}>
                {managers.slice(0, 3).map(person => <Avatar key={person.id} name={person.name} color={person.avatarColor} size={30} />)}
              </View>
            </Card>
          )}
          <Card onPress={() => router.push('/(cto)/tasks')} style={{ flexDirection: 'row', paddingVertical: isDesktop ? 20 : 12 }}>
            {[{ label: 'Overdue', value: snapshot.overdueTasks, Icon: Flag }, { label: 'Blocked', value: snapshot.blockedTasks, Icon: Ban }].map(({ label, value, Icon }, i) => (
              <View key={label} style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 7, borderLeftWidth: i, borderColor: colors.border }}>
                <Icon size={17} color={colors.accent} />
                <Text style={[TYPOGRAPHY.h2, { color: colors.text, fontWeight: '700' }]}>{value}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{label}</Text>
              </View>
            ))}
          </Card>
        </View>
      </View>

      <Card style={{ marginBottom: 18 }}>
        <SectionHeader title="Needs attention" actionLabel="See all" onAction={() => router.push('/(cto)/tasks')} />
        {isDesktop && criticalAttentionTasks.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 10 }}>
            {['Task / due date', 'Priority', 'Assignee', 'Status'].map((label, index) => (
              <Text key={label} style={[TYPOGRAPHY.captionMedium, { color: colors.textMuted }, index === 0 ? { flex: 1 } : { width: [0, 96, 150, 138][index] }]}>{label}</Text>
            ))}
          </View>
        )}
        {criticalAttentionTasks.length === 0 && <Text style={{ color: colors.textSecondary }}>No blocked or critical overdue tasks.</Text>}
        {criticalAttentionTasks.map(task => {
          const owner = employees.find(e => e.id === task.assigneeId);
          return (
            <Pressable key={task.id} accessibilityRole="button" onPress={() => router.push(`/task/${task.id}`)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, borderTopWidth: 1, borderColor: colors.borderSubtle, backgroundColor: pressed ? colors.primarySoft : colors.surface })}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text }]} numberOfLines={2}>{task.title}</Text>
                <Text style={[TYPOGRAPHY.micro, { color: isTaskOverdue(task) ? colors.error : colors.textSecondary }]}>{task.code} / {formatHumanDate(task.dueDate)}</Text>
                {task.status === 'blocked' && task.blockerReason && <Text numberOfLines={1} style={[TYPOGRAPHY.micro, { color: colors.textSecondary }]}>{task.blockerReason}</Text>}
              </View>
              {isDesktop && <>
                <View style={{ width: 96 }}><PriorityBadge priority={task.priority} /></View>
                <View style={{ width: 150, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  {owner && <Avatar name={owner.name} color={owner.avatarColor} size={26} />}
                  <Text numberOfLines={1} style={{ color: colors.textSecondary, flex: 1 }}>{owner?.name ?? 'Unassigned'}</Text>
                </View>
              </>}
              <View style={isDesktop ? { width: 112, alignItems: 'flex-start' } : undefined}>
                <StatusBadge status={task.status} />
              </View>
              {isDesktop && <ChevronRight size={16} color={colors.textMuted} />}
            </Pressable>
          );
        })}
      </Card>
      <Card onPress={() => router.push('/(cto)/teams')} style={{ marginBottom: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}>
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text }]}>{employees.length} people / {teams.length} teams</Text>
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.primary }]}>{activeProjectsCount} active projects</Text>
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.textSecondary }]}>{snapshot.onTimeCompletionRate}% on time</Text>
      </Card>

      {loadingInsights && !intel ? <DashboardSkeleton /> : intel ? (
        <View style={{ marginBottom: SPACING.xl }}>
          <DeliveryPulseBar pulse={intel.deliveryPulse} title="Company Delivery Pulse" />
          <DailyBriefCard brief={intel.dailyBrief} />
          <SectionHeader
            title="Strategic Decision Center"
            actionLabel="All Insights"
            onAction={() => router.push('/intelligence/actions' as never)}
          />
          <ActionCenterList actions={intel.topActions} limit={3} />
        </View>
      ) : null}

      <LiveWorkingNowCard title="Live Working Now (Org)" />

      {/* Responsive Workspace Body */}
      {isDesktop ? (
        <View style={styles.desktopColumns}>
          <View style={styles.desktopPrimaryCol}>
            {deliverySection}
            {capacitySection}
          </View>
          <View style={styles.desktopSecondaryCol}>
            {attentionSection}
            {milestonesSection}
            {myWorkSection}
          </View>
        </View>
      ) : (
        <View>
          {deliverySection}
          {attentionSection}
          {capacitySection}
          {milestonesSection}
          {myWorkSection}
        </View>
      )}

      {/* Strategic Approval Bottom Sheet */}
      <BottomSheetModal
        visible={Boolean(selectedApproval)}
        title="Strategic Approval"
        onClose={() => setSelectedApproval(null)}>
        {selectedApproval ? (
          <View style={{ gap: SPACING.md }}>
            <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>{selectedApproval.title}</Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>{selectedApproval.description}</Text>
            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm }}>
              <PrimaryButton
                title="Reject"
                variant="secondary"
                onPress={() => {
                  decideStrategicApproval(selectedApproval.id, 'rejected');
                  setSelectedApproval(null);
                  showToast({ type: 'info', title: 'Decision Recorded', message: 'Strategic request marked as rejected.' });
                }}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Approve"
                icon={<ShieldCheck size={16} color={colors.white} />}
                onPress={() => {
                  decideStrategicApproval(selectedApproval.id, 'approved');
                  setSelectedApproval(null);
                  showToast({ type: 'success', title: 'Strategic Request Approved', message: 'Approval recorded and persisted.' });
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  kpiIconBox: {
    width: 32,
    height: 32,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desktopColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xxl,
  },
  desktopPrimaryCol: {
    flex: 1.55,
  },
  desktopSecondaryCol: {
    flex: 1,
  },
  sectionBlock: {
    marginBottom: SPACING.xxl,
  },

});
