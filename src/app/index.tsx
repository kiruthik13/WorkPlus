import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { useAppStore } from '@/stores/useAppStore';
import { useTheme } from '@/hooks/useTheme';
import { useNetworkAccess } from '@/features/network/NetworkAccessProvider';
import { evaluateRouteAccess } from '@/features/network/NetworkAccessGuard';

export default function IndexScreen() {
  const hydrated = useAppStore((s) => s.hydrated);
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const { state: networkState, isChecking } = useNetworkAccess();
  const { colors } = useTheme();

  useEffect(() => {
    if (!hydrated || isChecking) return;
    const user = employees.find((e) => e.id === activeUserId);
    const decision = evaluateRouteAccess({
      networkState,
      hasActiveSession: Boolean(user),
      userRole: user?.role,
      topSegment: undefined,
    });
    if (decision.redirectTo) {
      router.replace(decision.redirectTo as never);
    }
  }, [hydrated, isChecking, networkState, activeUserId, employees]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}
