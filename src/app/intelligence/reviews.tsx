import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Clock, ShieldCheck } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { fetchReviewInsightsApi } from '@/features/intelligence/api/intelligenceApi';
import { ReviewInsightsResult } from '@/features/intelligence/types/intelligence.types';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function ReviewInsightsScreen() {
  const { colors } = useTheme();
  const [data, setData] = useState<ReviewInsightsResult | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!isBackendApiEnabled()) return;
    setLoading(true);
    try {
      setData(await fetchReviewInsightsApi());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isBackendApiEnabled()) return;
    let cancelled = false;
    fetchReviewInsightsApi()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ScreenContainer onRefresh={load} refreshing={loading}>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          Review & Quality Intelligence
        </Text>
      </Pressable>

      {!data ? (
        <EmptyState
          icon={<ShieldCheck size={24} color={colors.primary} />}
          title="Backend Mode Required"
          description="Review turnaround and first-pass approval metrics compute from PostgreSQL review history."
        />
      ) : (
        <View style={{ gap: SPACING.md }}>
          <Card>
            <View style={styles.row}>
              <ShieldCheck size={18} color={colors.primary} />
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                Operational Review Metrics
              </Text>
            </View>
            <View style={styles.metricGrid}>
              <View style={styles.metricCell}>
                <Text style={[TYPOGRAPHY.kpiValue, { color: colors.text }]}>{data.pendingQueueSize}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>Pending Queue</Text>
              </View>
              <View style={styles.metricCell}>
                <Text style={[TYPOGRAPHY.kpiValue, { color: colors.text }]}>
                  {data.firstPassApprovalRatePercent !== null ? `${data.firstPassApprovalRatePercent}%` : 'N/A'}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>First-Pass Approval</Text>
              </View>
              <View style={styles.metricCell}>
                <Text style={[TYPOGRAPHY.kpiValue, { color: colors.text }]}>
                  {data.avgPendingWaitHours !== null ? `${data.avgPendingWaitHours}h` : 'N/A'}
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>Avg Pending Wait</Text>
              </View>
              <View style={styles.metricCell}>
                <Text style={[TYPOGRAPHY.kpiValue, { color: colors.text }]}>{data.totalReworkCycles}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>Rework Cycles</Text>
              </View>
            </View>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: SPACING.sm }]}>
              Reviewed cohort: {data.reviewedCohortCount} task(s) • Completed review turnaround:{' '}
              {data.avgReviewTurnaroundHours !== null ? `${data.avgReviewTurnaroundHours}h` : 'N/A'}
            </Text>
          </Card>

          <SectionHeader title={`Pending Reviews (${data.pendingReviews.length})`} />
          {data.pendingReviews.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={24} color={colors.success} />}
              title="Review Queue Clear"
              description="No tasks are currently waiting for review."
            />
          ) : (
            data.pendingReviews.map((r) => (
              <Pressable
                key={r.taskId}
                onPress={() => router.push(`/task/${r.taskId}` as never)}
                style={[styles.pendingCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <Text numberOfLines={1} style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                    {r.taskCode} • {r.title}
                  </Text>
                  <Badge label={r.priority.toUpperCase()} tone={r.priority === 'critical' ? 'error' : 'warning'} />
                </View>
                <View style={[styles.row, { marginTop: 4 }]}>
                  <Clock size={13} color={colors.textMuted} />
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    Waiting {r.waitingHours}h • Submitted by {r.assigneeName}
                  </Text>
                </View>
              </Pressable>
            ))
          )}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md, marginTop: SPACING.md },
  metricCell: { minWidth: '42%' },
  pendingCard: { borderWidth: 1, borderRadius: RADII.lg, padding: SPACING.md },
});
