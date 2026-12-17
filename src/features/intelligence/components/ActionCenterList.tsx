import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AlertTriangle, ArrowUpRight, CheckCircle2 } from 'lucide-react-native';
import { Badge, Card } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';
import { IntelligenceInsight } from '../types/intelligence.types';

interface Props {
  actions: IntelligenceInsight[];
  emptyMessage?: string;
  limit?: number;
}

export function ActionCenterList({
  actions,
  emptyMessage = 'No urgent bottlenecks or risk actions detected right now.',
  limit = 5,
}: Props) {
  const { colors } = useTheme();
  const visible = actions.slice(0, limit);

  if (visible.length === 0) {
    return (
      <Card>
        <View style={styles.emptyRow}>
          <CheckCircle2 size={18} color={colors.success} />
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, flex: 1 }]}>
            {emptyMessage}
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <View style={{ gap: SPACING.sm }}>
      {visible.map((item) => {
        const tone =
          item.severity === 'critical'
            ? 'error'
            : item.severity === 'high'
              ? 'warning'
              : 'info';
        return (
          <Pressable
            key={item.id}
            onPress={() => router.push(item.actionRoute as never)}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.9 : 1,
              },
            ]}>
            <View style={styles.topRow}>
              <View style={styles.titleWrap}>
                <AlertTriangle
                  size={15}
                  color={
                    item.severity === 'critical'
                      ? colors.error
                      : item.severity === 'high'
                        ? colors.warning
                        : colors.primary
                  }
                />
                <Text
                  numberOfLines={2}
                  style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                  {item.title}
                </Text>
              </View>
              <Badge label={item.severity.toUpperCase()} tone={tone} />
            </View>

            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 6 }]}>
              {item.explanation}
            </Text>

            <View style={styles.metaRow}>
              <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>
                {item.supportingMetric} • {item.responsiblePerson.name}
              </Text>
              <View style={styles.actionPill}>
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
                  {item.canExecute ? 'Act' : 'Inspect'}
                </Text>
                <ArrowUpRight size={13} color={colors.textSecondary} />
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  metaRow: {
    marginTop: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
