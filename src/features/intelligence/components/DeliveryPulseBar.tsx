import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';
import { DeliveryPulseSummary } from '../types/intelligence.types';

interface Props {
  pulse: DeliveryPulseSummary;
  title?: string;
}

export function DeliveryPulseBar({ pulse, title = 'Delivery Pulse' }: Props) {
  const { colors } = useTheme();
  const total = Math.max(1, pulse.totalEvaluated);

  const segments = [
    { key: 'onTrack', label: 'On Track', count: pulse.onTrack, color: colors.success },
    { key: 'attention', label: 'Attention', count: pulse.attentionRequired, color: colors.info },
    { key: 'atRisk', label: 'At Risk', count: pulse.atRisk, color: colors.warning },
    { key: 'blocked', label: 'Blocked', count: pulse.blocked, color: colors.purple },
    { key: 'overdue', label: 'Overdue', count: pulse.overdue, color: colors.error },
  ];

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>{title}</Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>
          {pulse.totalEvaluated} active deliverable(s)
        </Text>
      </View>

      <View style={[styles.barTrack, { backgroundColor: colors.elevatedSurface }]}>
        {segments.map((seg) => {
          if (seg.count <= 0) return null;
          return (
            <View
              key={seg.key}
              style={{
                flex: seg.count / total,
                backgroundColor: seg.color,
                height: '100%',
              }}
            />
          );
        })}
      </View>

      <View style={styles.legendRow}>
        {segments.map((seg) => (
          <View key={seg.key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: seg.color }]} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {seg.label}: <Text style={{ color: colors.text, fontWeight: '700' }}>{seg.count}</Text>
            </Text>
          </View>
        ))}
        {pulse.insufficientData > 0 ? (
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.textMuted }]} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>
              Insufficient Data: {pulse.insufficientData}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  barTrack: {
    height: 10,
    borderRadius: RADII.full,
    overflow: 'hidden',
    flexDirection: 'row',
    marginBottom: SPACING.md,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
