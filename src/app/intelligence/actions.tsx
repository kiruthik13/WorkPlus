import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  ScreenContainer,
  SectionHeader,
  SegmentedControl,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';
import {
  fetchActionsIntelligenceApi,
  fetchDeliveryRisksApi,
  fetchEffortAnalysisApi,
} from '@/features/intelligence/api/intelligenceApi';
import { ActionCenterList } from '@/features/intelligence/components/ActionCenterList';
import { DeliveryPulseBar } from '@/features/intelligence/components/DeliveryPulseBar';
import { useDashboardIntelligence } from '@/features/intelligence/hooks/useIntelligence';
import {
  EffortAnalysisResult,
  IntelligenceInsight,
  TaskRiskForecast,
  DeliveryPulseSummary,
} from '@/features/intelligence/types/intelligence.types';

export default function IntelligenceActionsScreen() {
  const { colors } = useTheme();
  const backendMode = isBackendApiEnabled();
  const demoFallback = useDashboardIntelligence();
  const [tab, setTab] = useState<'actions' | 'risks' | 'effort'>('actions');
  const [actions, setActions] = useState<IntelligenceInsight[]>([]);
  const [pulse, setPulse] = useState<DeliveryPulseSummary | null>(null);
  const [forecasts, setForecasts] = useState<TaskRiskForecast[]>([]);
  const [effort, setEffort] = useState<EffortAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!backendMode) {
      if (demoFallback.data) {
        setActions(demoFallback.data.topActions);
        setPulse(demoFallback.data.deliveryPulse);
        setForecasts(demoFallback.data.topRisks);
      }
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [actRes, riskRes, effRes] = await Promise.all([
        fetchActionsIntelligenceApi(),
        fetchDeliveryRisksApi(),
        fetchEffortAnalysisApi(),
      ]);
      setActions(actRes.actions);
      setPulse(riskRes.summary);
      setForecasts(riskRes.forecasts);
      setEffort(effRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load intelligence.');
    } finally {
      setLoading(false);
    }
  }, [backendMode, demoFallback.data]);

  useEffect(() => {
    let cancelled = false;
    if (!backendMode) return;
    Promise.all([
      fetchActionsIntelligenceApi(),
      fetchDeliveryRisksApi(),
      fetchEffortAnalysisApi(),
    ])
      .then(([actRes, riskRes, effRes]) => {
        if (cancelled) return;
        setActions(actRes.actions);
        setPulse(riskRes.summary);
        setForecasts(riskRes.forecasts);
        setEffort(effRes);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load intelligence.');
      });
    return () => {
      cancelled = true;
    };
  }, [backendMode]);

  const activeActions = backendMode ? actions : (demoFallback.data?.topActions ?? []);
  const activePulse = backendMode ? pulse : (demoFallback.data?.deliveryPulse ?? null);
  const activeForecasts = backendMode ? forecasts : (demoFallback.data?.topRisks ?? []);

  return (
    <ScreenContainer onRefresh={load} refreshing={loading}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
            Decision Intelligence
          </Text>
        </Pressable>
        <Pressable onPress={load} style={styles.refreshBtn}>
          <RefreshCw size={18} color={colors.primary} />
        </Pressable>
      </View>

      <SegmentedControl
        value={tab}
        onChange={(v) => setTab(v as 'actions' | 'risks' | 'effort')}
        options={[
          { label: 'Action Center', value: 'actions' },
          { label: 'Delivery Risks', value: 'risks' },
          { label: 'Effort Variance', value: 'effort' },
        ]}
      />

      {error ? (
        <Card style={{ marginTop: SPACING.md }}>
          <Text style={[TYPOGRAPHY.body, { color: colors.error }]}>{error}</Text>
        </Card>
      ) : null}

      {activePulse ? (
        <View style={{ marginTop: SPACING.md }}>
          <DeliveryPulseBar pulse={activePulse} />
        </View>
      ) : null}

      {tab === 'actions' ? (
        <View style={{ marginTop: SPACING.sm }}>
          <SectionHeader title={`Recommended Actions (${activeActions.length})`} />
          <ActionCenterList actions={activeActions} limit={30} />
        </View>
      ) : null}

      {tab === 'risks' ? (
        <View style={{ marginTop: SPACING.sm, gap: SPACING.sm }}>
          <SectionHeader title={`Delivery Risk Forecasts (${activeForecasts.length})`} />
          {activeForecasts.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 size={24} color={colors.success} />}
              title="No Active Forecasts"
              description="All authorized deliverables are completed."
            />
          ) : (
            activeForecasts.slice(0, 25).map((f) => {
              const tone =
                f.riskCategory === 'Overdue' || f.riskCategory === 'At Risk'
                  ? 'error'
                  : f.riskCategory === 'Blocked' || f.riskCategory === 'Attention Required'
                    ? 'warning'
                    : f.riskCategory === 'Insufficient Data'
                      ? 'neutral'
                      : 'success';
              return (
                <Pressable
                  key={f.taskId}
                  onPress={() => router.push(`/task/${f.taskId}` as never)}
                  style={[styles.riskCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.riskTop}>
                    <Text numberOfLines={1} style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                      {f.taskCode} • {f.title}
                    </Text>
                    <Badge label={f.riskCategory} tone={tone} />
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                    {f.reason}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 4 }]}>
                    Owner: {f.assigneeName} • {f.projectName}
                    {f.dueDate ? ` • Due ${f.dueDate}` : ''}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>
      ) : null}

      {tab === 'effort' ? (
        <View style={{ marginTop: SPACING.sm, gap: SPACING.sm }}>
          <SectionHeader title="Estimated vs Actual Effort" />
          {!effort ? (
            <EmptyState
              icon={<CheckCircle2 size={24} color={colors.textMuted} />}
              title="Backend Required"
              description="Effort variance intelligence computes across server-authoritative work logs."
            />
          ) : (
            <>
              <Card>
                <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                  Completed Sample ({effort.completedSampleSize} tasks)
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                  Estimated: {Math.round((effort.totalEstimatedMinutes / 60) * 10) / 10}h • Actual:{' '}
                  {Math.round((effort.totalActualMinutes / 60) * 10) / 10}h • Variance:{' '}
                  {effort.aggregateVariancePercent !== null ? `${effort.aggregateVariancePercent}%` : 'N/A'}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 4 }]}>
                  {effort.note}
                </Text>
              </Card>
              {effort.items.slice(0, 20).map((item) => (
                <Card key={item.taskId}>
                  <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                    {item.taskCode} • {item.title}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                    Est: {item.estimatedMinutes !== null ? `${Math.round((item.estimatedMinutes / 60) * 10) / 10}h` : 'N/A'} •
                    Logged: {Math.round((item.actualMinutes / 60) * 10) / 10}h • Variance:{' '}
                    {item.variancePercent !== null ? `${item.variancePercent > 0 ? '+' : ''}${item.variancePercent}%` : 'In Progress / N/A'}
                  </Text>
                </Card>
              ))}
            </>
          )}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  refreshBtn: { padding: 8 },
  riskCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  riskTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
});
