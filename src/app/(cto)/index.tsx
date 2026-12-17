import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { format } from 'date-fns';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  FolderKanban,
  Layers,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react-native';
import {
  AttentionRow,
  Badge,
  BottomSheetModal,
  Card,
  ListRow,
  PrimaryButton,
  ProjectProgressRow,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { TrendSparklineChart } from '@/components/charts/Charts';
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
  const { colors } = useTheme();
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
  const { data: intel } = useDashboardIntelligence();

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

  const onTimeToneColor =
    snapshot.onTimeCompletionRate >= 80
      ? colors.success
      : snapshot.onTimeCompletionRate >= 50
        ? colors.warning
        : colors.error;

  const kpiModules = [
    {
      label: 'Workforce',
      value: `${employees.length}`,
      detail: `${managers.length} Managers • ${teams.length} Teams`,
      accent: colors.primary,
      iconBg: colors.primarySoft,
      icon: <Users size={ICON_SIZES.md} color={colors.primary} />,
      onPress: () => router.push('/(cto)/teams' as never),
    },
    {
      label: 'Active Projects',
      value: `${activeProjectsCount}`,
      detail: `${atRiskProjectsCount} at risk • ${projects.length} total`,
      accent: colors.text,
      iconBg: colors.elevatedSurface,
      icon: <FolderKanban size={ICON_SIZES.md} color={colors.text} />,
      onPress: () => router.push('/(cto)/reports' as never),
    },
    {
      label: 'Completion Rate',
      value: `${snapshot.completionRate}%`,
      detail: `${snapshot.completedTasks}/${snapshot.totalTasks} closed • On-time: ${snapshot.onTimeCompletionRate}% (${snapshot.onTimeCompletedCount}/${snapshot.completedTasks})`,
      accent: onTimeToneColor,
      iconBg: snapshot.onTimeCompletionRate >= 80 ? colors.successSoft : snapshot.onTimeCompletionRate >= 50 ? colors.warningSoft : colors.errorSoft,
      icon: <CheckCircle2 size={ICON_SIZES.md} color={onTimeToneColor} />,
      onPress: () => router.push('/(cto)/reports' as never),
    },
    {
      label: 'Attention Required',
      value: `${snapshot.attentionTasksCount}`,
      detail: `${snapshot.blockedTasks} blocked • ${snapshot.overdueTasks} overdue`,
      accent: snapshot.attentionTasksCount > 0 ? colors.error : colors.success,
      iconBg: snapshot.attentionTasksCount > 0 ? colors.errorSoft : colors.successSoft,
      icon: <AlertTriangle size={ICON_SIZES.md} color={snapshot.attentionTasksCount > 0 ? colors.error : colors.success} />,
      onPress: () => router.push('/(cto)/tasks' as never),
    },
  ];

  const deliverySection = (
    <View style={styles.sectionBlock}>
      <SectionHeader
        title="Project Delivery Health"
        subtitle="Completion progress across active initiatives"
        actionLabel="Full Analytics"
        onAction={() => router.push('/(cto)/reports' as never)}
      />
      <Card noPadding>
        <View style={[styles.chartHeaderBox, { borderBottomColor: colors.borderSubtle }]}>
          <View style={styles.chartMetaRow}>
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>
              Weekly Closed Deliverables Trend
            </Text>
            <Badge
              label={`${snapshot.completedTasks} closed`}
              tone="primary"
            />
          </View>
          <TrendSparklineChart
            data={[18, 22, 26, 29, 32, snapshot.completedTasks]}
            labels={['W-5', 'W-4', 'W-3', 'W-2', 'W-1', 'Now']}
            height={110}
            color={colors.primary}
          />
        </View>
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

  const attentionSection = (
    <View style={styles.sectionBlock}>
      <SectionHeader
        title="Decisions & Escalations"
        subtitle="Strategic approvals & critical blockers"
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
            showDivider={idx < pendingApprovals.length - 1 || criticalAttentionTasks.length > 0}
          />
        ))}
        {criticalAttentionTasks.map((t, idx) => (
          <AttentionRow
            key={t.id}
            code={t.code}
            title={t.title}
            subtitle={t.status === 'blocked' ? t.blockerReason ?? 'Blocked' : `Overdue • Due ${t.dueDate}`}
            tone={t.status === 'blocked' ? 'error' : 'warning'}
            onPress={() => router.push(`/task/${t.id}` as never)}
            showDivider={idx < criticalAttentionTasks.length - 1}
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
        title="Executive Overview"
        subtitle={`${format(new Date(), 'EEEE, MMM d')} • ${actor.name}`}
        profileHref="/(cto)/profile"
      />

      {/* Four Distinct KPI Modules */}
      <View style={[styles.kpiRow, isDesktop ? styles.kpiRowDesktop : styles.kpiRowGrid]}>
        {kpiModules.map((kpi, idx) => (
          <Pressable
            key={idx}
            onPress={kpi.onPress}
            style={({ pressed }) => [
              styles.kpiCard,
              isDesktop ? styles.kpiCardDesktop : styles.kpiCardHalf,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              pressed && { opacity: 0.88 },
            ]}>
            <View style={styles.kpiTop}>
              <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]} numberOfLines={1}>
                {kpi.label}
              </Text>
              <View style={[styles.kpiIconBox, { backgroundColor: kpi.iconBg }]}>{kpi.icon}</View>
            </View>
            <Text
              style={[
                TYPOGRAPHY.kpiValue,
                { color: kpi.accent, fontVariant: ['tabular-nums'], marginTop: SPACING.md },
              ]}
              numberOfLines={1}>
              {kpi.value}
            </Text>
            <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary, marginTop: 4 }]} numberOfLines={2}>
              {kpi.detail}
            </Text>
          </Pressable>
        ))}
      </View>

      {intel ? (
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
  kpiRow: {
    marginBottom: SPACING.xxxl,
    gap: SPACING.md,
  },
  kpiRowDesktop: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
  },
  kpiRowGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  kpiCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  kpiCardDesktop: {
    flex: 1,
  },
  kpiCardHalf: {
    width: '48%',
    flexGrow: 1,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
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
  chartHeaderBox: {
    padding: SPACING.lg,
    borderBottomWidth: 1,
    gap: SPACING.sm,
  },
  chartMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
