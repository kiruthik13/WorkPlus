import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import {
  Clock,
  RefreshCw,
  ServerCrash,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react-native';
import { PrimaryButton, ScreenContainer } from '@/components/ui/Primitives';
import { NetworkSimulatorSheet } from '@/components/network/NetworkSimulatorSheet';
import { NetworkStatusIndicator } from '@/components/network/NetworkStatusIndicator';
import { useTheme } from '@/hooks/useTheme';
import { useNetworkAccess } from '@/features/network/NetworkAccessProvider';
import { useAppStore } from '@/stores/useAppStore';
import { NetworkAccessState } from '@/features/network/types';
import { SPACING, TYPOGRAPHY } from '@/theme/tokens';

function getStatePresentation(state: NetworkAccessState): {
  title: string;
  body: string;
  tone: 'primary' | 'success' | 'warning' | 'error';
} {
  switch (state) {
    case 'CHECKING_NETWORK':
      return {
        title: 'Verifying Company Network',
        body: 'Confirming internal intranet reachability and server identity before granting access.',
        tone: 'primary',
      };
    case 'AUTHORIZED_NETWORK':
      return {
        title: 'Company Network Verified',
        body: 'Intranet connection and internal server identity verified. Redirecting to workspace...',
        tone: 'success',
      };
    case 'UNAUTHORIZED_NETWORK':
      return {
        title: 'Company Intranet Required',
        body: 'WorkPulse is restricted to the authorized company Wi-Fi/LAN. Connect to the corporate network and retry.',
        tone: 'error',
      };
    case 'NETWORK_DISCONNECTED':
      return {
        title: 'Connection Interrupted',
        body: 'No active network connection detected. Reconnect to the company Wi-Fi/LAN to continue.',
        tone: 'warning',
      };
    case 'SERVER_UNREACHABLE':
      return {
        title: 'Internal Server Unavailable',
        body: 'The internal WorkPulse API could not be reached. Please retry or contact IT operations.',
        tone: 'warning',
      };
    case 'SERVER_IDENTITY_INVALID':
      return {
        title: 'Server Identity Verification Failed',
        body: 'The internal server TLS identity check failed. Access is blocked to protect company data.',
        tone: 'error',
      };
    case 'NETWORK_PERMISSION_DENIED':
      return {
        title: 'Network Permission Required',
        body: 'Grant network state permissions in device settings so WorkPulse can verify company intranet access.',
        tone: 'warning',
      };
    case 'SESSION_EXPIRED':
      return {
        title: 'Session Expired',
        body: 'Your company intranet connection is verified, but your session expired. Please sign in again.',
        tone: 'warning',
      };
  }
}

export default function NetworkVerifyScreen() {
  const { colors } = useTheme();
  const {
    state,
    isChecking,
    isSimulatorEnabled,
    revalidate,
    triggerPermissionDenied,
    triggerSessionExpired,
    openNetworkSettings,
  } = useNetworkAccess();
  const logout = useAppStore((s) => s.logout);
  const [simVisible, setSimVisible] = useState(false);

  const info = getStatePresentation(state);
  const iconBg =
    info.tone === 'success'
      ? colors.successSoft
      : info.tone === 'warning'
        ? colors.warningSoft
        : info.tone === 'error'
          ? colors.errorSoft
          : colors.primarySoft;
  const iconFg =
    info.tone === 'success'
      ? colors.success
      : info.tone === 'warning'
        ? colors.warning
        : info.tone === 'error'
          ? colors.error
          : colors.primary;

  const renderIcon = () => {
    if (isChecking) return <ActivityIndicator size="large" color={iconFg} />;
    switch (state) {
      case 'AUTHORIZED_NETWORK':
        return <ShieldCheck size={32} color={iconFg} />;
      case 'NETWORK_DISCONNECTED':
        return <WifiOff size={32} color={iconFg} />;
      case 'SERVER_UNREACHABLE':
        return <ServerCrash size={32} color={iconFg} />;
      case 'NETWORK_PERMISSION_DENIED':
        return <ShieldOff size={32} color={iconFg} />;
      case 'SESSION_EXPIRED':
        return <Clock size={32} color={iconFg} />;
      default:
        return <ShieldAlert size={32} color={iconFg} />;
    }
  };

  return (
    <ScreenContainer scroll={false} contentStyle={styles.container}>
      <View style={styles.centerBlock}>
        <NetworkStatusIndicator onPress={isSimulatorEnabled ? () => setSimVisible(true) : undefined} />

        <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>{renderIcon()}</View>

        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text, textAlign: 'center' }]}>{info.title}</Text>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, textAlign: 'center', marginTop: SPACING.sm }]}>
          {info.body}
        </Text>

        <View style={styles.actions}>
          {state === 'SESSION_EXPIRED' ? (
            <PrimaryButton
              title="Sign In Again"
              onPress={async () => {
                logout();
                await triggerSessionExpired(false);
              }}
            />
          ) : (
            <PrimaryButton
              title={isChecking ? 'Verifying...' : 'Retry Connection'}
              loading={isChecking}
              icon={<RefreshCw size={16} color={colors.white} />}
              onPress={async () => {
                if (state === 'NETWORK_PERMISSION_DENIED') {
                  await triggerPermissionDenied(false);
                } else {
                  await revalidate();
                }
              }}
            />
          )}

          {Platform.OS !== 'web' && state !== 'AUTHORIZED_NETWORK' && state !== 'CHECKING_NETWORK' ? (
            <PrimaryButton
              title="Open Network Settings"
              variant="secondary"
              icon={<Settings size={16} color={colors.text} />}
              onPress={openNetworkSettings}
            />
          ) : null}

          {isSimulatorEnabled ? (
            <PrimaryButton
              title="Dev Network Simulator"
              variant="tertiary"
              icon={<SlidersHorizontal size={16} color={colors.primary} />}
              onPress={() => setSimVisible(true)}
            />
          ) : null}
        </View>
      </View>

      <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, textAlign: 'center' }]}>
        Simulated Intranet Gate • Protected routes remain locked until verification succeeds
      </Text>

      <NetworkSimulatorSheet visible={simVisible} onClose={() => setSimVisible(false)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: SPACING.xxl,
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 420,
    alignSelf: 'center',
    width: '100%',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xxl,
    marginBottom: SPACING.xl,
  },
  actions: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.xxl,
  },
});
