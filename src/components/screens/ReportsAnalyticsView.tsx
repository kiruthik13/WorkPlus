import React, { useMemo, useState } from 'react';
import { Platform, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { CheckCircle2, Download, Send } from 'lucide-react-native';
import {
  Badge,
  Card,
  KpiGroup,
  PrimaryButton,
  ProjectProgressRow,
  ScreenContainer,
  SectionHeader,
  SegmentedControl,
} from '@/components/ui/Primitives';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { BarComparisonChart, TrendSparklineChart } from '@/components/charts/Charts';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { getVisibleEmployees, getVisibleTasks } from '@/permissions/rbac';
import {
  buildTasksCsv,
  computeAnalyticsSnapshot,
  computeProjectHealth,
  generateWeeklySummaryText,
} from '@/features/analytics/analyticsEngine';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export function ReportsAnalyticsView() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const weeklyReports = useAppStore((s) => s.weeklyReports);
  const saveWeeklyReport = useAppStore((s) => s.saveWeeklyReport);

  const actor = employees.find((e) => e.id === activeUserId);
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'daily'>('weekly');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const visibleTasks = useMemo(
    () => (actor ? getVisibleTasks(actor, tasks, employees, teams) : []),
    [actor, tasks, employees, teams],
  );
  const visibleEmployees = useMemo(
    () => (actor ? getVisibleEmployees(actor, employees, teams) : []),
    [actor, employees, teams],
  );

  const snapshot = useMemo(
    () => computeAnalyticsSnapshot(visibleTasks, visibleEmployees),
    [visibleTasks, visibleEmployees],
  );
  const projectHealth = useMemo(
    () => computeProjectHealth(projects, visibleTasks).filter((p) => p.totalTasks > 0),
    [projects, visibleTasks],
  );

  const generatedWeekly = useMemo(
    () => (actor ? generateWeeklySummaryText(actor, tasks) : { summaryText: '', completedTaskIds: [], hoursLogged: 0 }),
    [actor, tasks],
  );
  const existingDraft = weeklyReports.find((r) => r.employeeId === actor?.id);
  const [summaryText, setSummaryText] = useState(existingDraft?.summaryText ?? generatedWeekly.summaryText);

  if (!actor) return null;

  const handleExportCsv = async () => {
    try {
      const csv = buildTasksCsv(visibleTasks, employees, projects);
      if (Platform.OS === 'web') {
        await Share.share({ title: 'WorkPulse_Tasks_Report.csv', message: csv });
        setExportStatus('CSV report prepared via Share dialog.');
        return;
      }
      if (await Sharing.isAvailableAsync()) {
        const file = new FileSystem.File(FileSystem.Paths.cache, `workpulse_report_${Date.now()}.csv`);
        file.write(csv);
        await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export WorkPulse Report CSV' });
        setExportStatus('CSV exported successfully.');
      } else {
        await Share.share({ title: 'WorkPulse CSV Export', message: csv.slice(0, 2000) });
        setExportStatus('Shared CSV summary.');
      }
    } catch {
      showToast({
        type: 'warning',
        title: 'Export Unavailable',
        message: 'Local CSV sharing is unavailable on this device/simulator.',
      });
    }
  };

  const handleSaveWeekly = (submit: boolean) => {
    const res = saveWeeklyReport(
      summaryText,
      generatedWeekly.completedTaskIds,
      generatedWeekly.hoursLogged,
      submit,
    );
    if (res.ok) {
      showToast({
        type: 'success',
        title: submit ? 'Weekly Report Submitted' : 'Draft Saved',
        message: submit
          ? 'Your weekly work summary has been submitted and persisted locally.'
          : 'Weekly summary draft saved locally.',
      });
    } else {
      showToast({ type: 'error', title: 'Unable to Save', message: res.error ?? 'Check network access.' });
    }
  };

  return (
    <ScreenContainer>
      <DashboardHeader title="Reports" subtitle="Operational & delivery analytics" showCreate={false} />

      <SegmentedControl
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'daily', label: 'Daily' },
          { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' },
        ]}
      />

      {/* Consolidated KPI Summary */}
      <View style={styles.section}>
        <KpiGroup
          items={[
            { label: 'On-Time Delivery', value: `${snapshot.onTimeCompletionRate}%`, tone: 'success' },
            { label: '1st-Pass Approval', value: `${snapshot.firstPassApprovalRate}%`, tone: 'primary' },
            {
              label: 'Avg Utilization',
              value: `${snapshot.avgTeamUtilizationPct}%`,
              tone: snapshot.avgTeamUtilizationPct > 90 ? 'error' : 'neutral',
            },
            { label: 'Review Turnaround', value: `${snapshot.avgReviewTurnaroundHours}h`, sub: `${snapshot.completedTasks} closed` },
          ]}
        />
      </View>

      {/* Completion Trend */}
      <View style={styles.section}>
        <SectionHeader
          title="Completion Trend"
          subtitle={`${snapshot.completedTasks} of ${snapshot.totalTasks} countable tasks closed`}
        />
        <Card>
          <TrendSparklineChart
            data={
              period === 'daily'
                ? [4, 6, 5, 8, 9, 7, snapshot.completedTasks]
                : period === 'weekly'
                  ? [14, 19, 22, 27, 31, snapshot.completedTasks]
                  : [38, 45, 52, snapshot.completedTasks]
            }
            labels={
              period === 'daily'
                ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Now']
                : period === 'weekly'
                  ? ['W-5', 'W-4', 'W-3', 'W-2', 'W-1', 'Now']
                  : ['M-3', 'M-2', 'M-1', 'Now']
            }
          />
        </Card>
      </View>

      {/* Effort & Quality Breakdown */}
      <View style={styles.section}>
        <SectionHeader title="Effort & Risk" subtitle="Estimated vs. actual hours" />
        <Card>
          <BarComparisonChart
            items={[
              { label: 'Estimated Effort', value: snapshot.estimatedHoursTotal, color: colors.primary, suffix: 'h' },
              { label: 'Actual Logged', value: Math.round(snapshot.actualHoursTotal), color: colors.info, suffix: 'h' },
              { label: 'Overdue Rate', value: snapshot.overdueRate, color: colors.error, suffix: '%' },
              { label: 'Blocked Tasks', value: snapshot.blockedTasks, color: colors.warning },
            ]}
          />
        </Card>
      </View>

      {/* Project Delivery Health */}
      <View style={styles.section}>
        <SectionHeader title="Project Progress" />
        <Card noPadding>
          {projectHealth.slice(0, 5).map((item, idx, arr) => (
            <ProjectProgressRow
              key={item.project.id}
              name={item.project.name}
              meta={`${item.completedTasks}/${item.totalTasks} done • ${item.healthLabel}`}
              percentage={item.completionPct}
              color={item.healthLabel === 'Healthy' ? colors.success : item.healthLabel === 'At Risk' ? colors.warning : colors.error}
              showDivider={idx < arr.length - 1}
            />
          ))}
        </Card>
      </View>

      {/* Editable Weekly Work Summary */}
      <View style={styles.section}>
        <View style={styles.summaryHeader}>
          <SectionHeader title="Weekly Summary" subtitle="Editable digest from your tasks" />
          <Badge label={existingDraft?.status === 'submitted' ? 'Submitted' : 'Draft'} tone={existingDraft?.status === 'submitted' ? 'success' : 'info'} />
        </View>
        <Card>
          <TextInput
            value={summaryText}
            onChangeText={setSummaryText}
            multiline
            style={[
              styles.summaryInput,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface },
            ]}
          />
          <View style={styles.btnRow}>
            <PrimaryButton title="Save Draft" variant="secondary" onPress={() => handleSaveWeekly(false)} style={{ flex: 1 }} />
            <PrimaryButton
              title="Submit"
              icon={<Send size={15} color={colors.white} />}
              onPress={() => handleSaveWeekly(true)}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      </View>

      {/* CSV Export */}
      <Card>
        <SectionHeader title="Export Data" subtitle="Local CSV export of authorized tasks" />
        <PrimaryButton
          title="Export Tasks to CSV"
          variant="secondary"
          icon={<Download size={16} color={colors.primary} />}
          onPress={handleExportCsv}
        />
        {exportStatus ? (
          <View style={styles.exportRow}>
            <CheckCircle2 size={14} color={colors.success} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.success }]}>{exportStatus}</Text>
          </View>
        ) : null}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: SPACING.xxl },
  summaryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  summaryInput: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: SPACING.md,
    minHeight: 136,
    textAlignVertical: 'top',
    fontSize: 13,
    lineHeight: 19,
  },
  btnRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.md },
  exportRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.sm },
});
