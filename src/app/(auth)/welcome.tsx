import { WorkPulseLogo } from '@/components/brand/WorkPulseLogo';
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowRight, BarChart3, Layers, ShieldCheck } from 'lucide-react-native';
import { Card, ListRow, PrimaryButton, ScreenContainer } from '@/components/ui/Primitives';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useTheme } from '@/hooks/useTheme';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function WelcomeScreen() {
  const { colors } = useTheme();
  const { isDesktop } = useResponsiveLayout();
  const isWebDesktop = Platform.OS === 'web' && isDesktop;

  return (
    <ScreenContainer contentStyle={isWebDesktop ? styles.webScrollContent : undefined}>
      <View
        style={
          isWebDesktop
            ? [styles.webCard, { backgroundColor: colors.surface, borderColor: colors.border }]
            : undefined
        }>
        <View style={[styles.brandBlock, isWebDesktop ? styles.webBrandBlock : undefined]}>
          <View style={[styles.logoBox, { backgroundColor: colors.primarySoft }]}>
            <WorkPulseLogo size={30} showWordmark={false} />
          </View>
          <Text style={[TYPOGRAPHY.pageTitle, { color: colors.text, marginTop: SPACING.lg }]}>WorkPulse</Text>
          <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: SPACING.sm }]}>
            Plan the work, balance team workloads and see what needs attention.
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
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  webScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  webCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADII.xl,
    padding: SPACING.xxl,
  },
  brandBlock: {
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  webBrandBlock: {
    paddingTop: 0,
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
