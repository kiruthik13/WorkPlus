import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Activity, ArrowRight, BarChart3, Layers, ShieldCheck } from 'lucide-react-native';
import { Card, ListRow, PrimaryButton, ScreenContainer } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { ICON_SIZES, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function WelcomeScreen() {
  const { colors } = useTheme();

  return (
    <ScreenContainer>
      <View style={styles.brandBlock}>
        <View style={[styles.logoBox, { backgroundColor: colors.primarySoft }]}>
          <Activity size={26} color={colors.primary} strokeWidth={2.2} />
        </View>
        <Text style={[TYPOGRAPHY.pageTitle, { color: colors.text, marginTop: SPACING.lg }]}>WorkPulse</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: SPACING.sm }]}>
          Calm, structured task orchestration, team capacity intelligence, and delivery clarity for engineering organizations.
        </Text>
      </View>

      <Card noPadding style={{ marginBottom: SPACING.xxl }}>
        <ListRow
          left={
            <View style={[styles.iconCell, { backgroundColor: colors.primarySoft }]}>
              <Layers size={ICON_SIZES.md} color={colors.primary} />
            </View>
          }
          title="Hierarchical Delegation"
          subtitle="CTO → Managers → Team Leads → Members"
          showDivider
        />
        <ListRow
          left={
            <View style={[styles.iconCell, { backgroundColor: colors.successSoft }]}>
              <ShieldCheck size={ICON_SIZES.md} color={colors.success} />
            </View>
          }
          title="Role-Scoped Isolation"
          subtitle="Team data isolation & review approval gates"
          showDivider
        />
        <ListRow
          left={
            <View style={[styles.iconCell, { backgroundColor: colors.infoSoft }]}>
              <BarChart3 size={ICON_SIZES.md} color={colors.info} />
            </View>
          }
          title="Workload & Risk Intelligence"
          subtitle="Capacity simulation & deadline risk alerts"
        />
      </Card>

      <PrimaryButton
        title="Continue to Sign In"
        onPress={() => router.push('/(auth)/login' as never)}
        icon={<ArrowRight size={17} color={colors.white} />}
      />

      <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, textAlign: 'center', marginTop: SPACING.lg }]}>
        Frontend Prototype • Local Persistence • 34 Employees & 108 Tasks
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  brandBlock: {
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  logoBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCell: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
