import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, FlaskConical } from 'lucide-react-native';
import { Badge, BottomSheetModal, ListRow, PrimaryButton } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { NETWORK_SIMULATION_OPTIONS } from '@/features/network/NetworkAccessService';
import { useNetworkAccess } from '@/features/network/NetworkAccessProvider';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export function NetworkSimulatorSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const {
    scenario,
    isSimulatorEnabled,
    setScenario,
    triggerPermissionDenied,
    triggerSessionExpired,
  } = useNetworkAccess();

  if (!isSimulatorEnabled) {
    return null;
  }

  return (
    <BottomSheetModal
      visible={visible}
      title="Dev Network Simulator"
      onClose={onClose}>
      <View style={[styles.notice, { backgroundColor: colors.warningSoft }]}>
        <FlaskConical size={16} color={colors.warning} />
        <Text style={[TYPOGRAPHY.caption, { color: colors.warning, flex: 1 }]}>
          Prototype-only simulator. Disabled in production builds; never used as an authorization bypass.
        </Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {NETWORK_SIMULATION_OPTIONS.map((opt, idx) => {
          const active = opt.scenario === scenario;
          return (
            <ListRow
              key={opt.scenario}
              title={opt.label}
              subtitle={opt.description}
              right={
                active ? (
                  <Check size={18} color={colors.primary} />
                ) : (
                  <Badge
                    label={opt.expectedState === 'AUTHORIZED_NETWORK' ? 'Allow' : 'Block'}
                    tone={opt.expectedState === 'AUTHORIZED_NETWORK' ? 'success' : 'error'}
                  />
                )
              }
              onPress={async () => {
                await setScenario(opt.scenario);
                onClose();
              }}
              showDivider={idx < NETWORK_SIMULATION_OPTIONS.length - 1}
            />
          );
        })}

        <View style={[styles.edgeActions, { borderTopColor: colors.borderSubtle }]}>
          <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginBottom: SPACING.sm }]}>
            EDGE-STATE TRIGGERS (SIMULATED)
          </Text>
          <View style={styles.btnRow}>
            <PrimaryButton
              title="Permission Denied"
              variant="secondary"
              onPress={async () => {
                await triggerPermissionDenied(true);
                onClose();
              }}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              title="Session Expired"
              variant="secondary"
              onPress={async () => {
                await triggerSessionExpired(true);
                onClose();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.sm,
    marginBottom: SPACING.md,
  },
  edgeActions: {
    borderTopWidth: 1,
    paddingTop: SPACING.md,
    marginTop: SPACING.sm,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
