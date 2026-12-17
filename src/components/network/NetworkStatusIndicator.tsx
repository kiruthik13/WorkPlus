import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ShieldAlert, ShieldCheck, WifiOff } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { useNetworkAccess } from '@/features/network/NetworkAccessProvider';
import { RADII, TYPOGRAPHY } from '@/theme/tokens';

export function NetworkStatusIndicator({ onPress }: { onPress?: () => void }) {
  const { colors } = useTheme();
  const { state, isAuthorized } = useNetworkAccess();

  const bg = isAuthorized
    ? colors.successSoft
    : state === 'NETWORK_DISCONNECTED' || state === 'SERVER_UNREACHABLE'
      ? colors.warningSoft
      : colors.errorSoft;
  const fg = isAuthorized
    ? colors.success
    : state === 'NETWORK_DISCONNECTED' || state === 'SERVER_UNREACHABLE'
      ? colors.warning
      : colors.error;

  const label =
    state === 'AUTHORIZED_NETWORK'
      ? 'Intranet Verified (Simulated)'
      : state === 'CHECKING_NETWORK'
        ? 'Checking Intranet...'
        : state === 'NETWORK_DISCONNECTED'
          ? 'Disconnected (Simulated)'
          : state === 'SERVER_UNREACHABLE'
            ? 'Server Unreachable (Simulated)'
            : state === 'SESSION_EXPIRED'
              ? 'Session Expired (Simulated)'
              : 'Unauthorized Network (Simulated)';

  const Icon = isAuthorized ? ShieldCheck : state === 'NETWORK_DISCONNECTED' ? WifiOff : ShieldAlert;

  const content = (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Icon size={13} color={fg} />
      <Text style={[TYPOGRAPHY.micro, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} hitSlop={6}>
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
    alignSelf: 'flex-start',
  },
});
