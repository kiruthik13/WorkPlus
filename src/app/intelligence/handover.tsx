import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ArrowRightLeft, Lock } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useAppStore } from '@/stores/useAppStore';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { previewHandoverApi } from '@/features/intelligence/api/intelligenceApi';
import { HandoverPreviewResult } from '@/features/intelligence/types/intelligence.types';
import { ICON_SIZES, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function HandoverAssistantScreen() {
  const { employeeId } = useLocalSearchParams<{ employeeId?: string }>();
  const { colors } = useTheme();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const actor = employees.find((e) => e.id === activeUserId);

  const [selectedId, setSelectedId] = useState<string | undefined>(employeeId);
  const [preview, setPreview] = useState<HandoverPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId || !isBackendApiEnabled()) return;
    let cancelled = false;
    previewHandoverApi(selectedId)
      .then((res) => {
        if (!cancelled) {
          setPreview(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to preview handover.');
          setPreview(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  if (!actor || (actor.role !== 'cto' && actor.role !== 'manager')) {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>Handover Assistant</Text>
        </Pressable>
        <EmptyState
          icon={<Lock size={24} color={colors.error} />}
          title="Authorized Roles Only"
          description="Task handover previews are restricted to CTO and authorized Managers."
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          Task Handover Assistant
        </Text>
      </Pressable>

      {!selectedId ? (
        <Card>
          <SectionHeader title="Select Employee for Handover Preview" />
          <View style={{ gap: SPACING.xs }}>
            {employees
              .filter((e) => e.isActive && e.id !== actor.id)
              .slice(0, 12)
              .map((e) => (
                <PrimaryButton
                  key={e.id}
                  title={`${e.name} (${e.employeeCode})`}
                  variant="secondary"
                  onPress={() => setSelectedId(e.id)}
                />
              ))}
          </View>
        </Card>
      ) : null}

      {error ? (
        <Card style={{ marginTop: SPACING.md }}>
          <Text style={[TYPOGRAPHY.body, { color: colors.error }]}>{error}</Text>
        </Card>
      ) : null}

      {preview ? (
        <View style={{ marginTop: SPACING.md, gap: SPACING.md }}>
          <Card>
            <View style={styles.row}>
              <ArrowRightLeft size={18} color={colors.primary} />
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                {preview.employee.name} ({preview.employee.employeeCode})
              </Text>
              <Badge label={`${preview.activeAssignedCount} active`} tone="warning" />
            </View>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 6 }]}>
              Pending Reviews: {preview.pendingReviewsCount} • Blocked: {preview.blockedTasksCount} •
              Running Timers: {preview.runningTimersCount} • Remaining Effort:{' '}
              {Math.round((preview.totalRemainingMinutes / 60) * 10) / 10}h
            </Text>
          </Card>

          <Card>
            <SectionHeader title="Handover Checklist" />
            {preview.handoverChecklist.map((step, i) => (
              <Text key={i} style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginBottom: 4 }]}>
                {i + 1}. {step}
              </Text>
            ))}
          </Card>

          <Card>
            <SectionHeader title="Recommended Replacements" />
            {preview.recommendedReplacements.map((c) => (
              <Text key={c.employeeId} style={[TYPOGRAPHY.caption, { color: colors.text, marginBottom: 4 }]}>
                • {c.name} ({c.projectedUtilizationPercent}% projected) — {c.explanation}
              </Text>
            ))}
          </Card>
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
