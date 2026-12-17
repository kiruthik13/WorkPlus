import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';
import { DailyBriefResult } from '../types/intelligence.types';

interface Props {
  brief: DailyBriefResult;
}

export function DailyBriefCard({ brief }: Props) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.primarySoft,
          borderColor: colors.primary + '33',
        },
      ]}>
      <View style={styles.header}>
        <Sparkles size={16} color={colors.primary} />
        <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
          Daily Work Brief
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>
          Live
        </Text>
      </View>
      <View style={{ gap: 4, marginTop: 6 }}>
        {brief.highlights.map((line, i) => (
          <Text key={i} style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            • {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
