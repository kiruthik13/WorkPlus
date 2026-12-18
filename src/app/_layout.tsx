import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { WorkPulseLogo } from '@/components/brand/WorkPulseLogo';
import { useAppStore } from '@/stores/useAppStore';
import { useTheme } from '@/hooks/useTheme';
import { Role } from '@/types/domain';
import { QueryClientProvider } from '@tanstack/react-query';
import { workpulseQueryClient } from '@/services/api/queryClient';
import { NetworkAccessProvider, useNetworkAccess } from '@/features/network/NetworkAccessProvider';
import { evaluateRouteAccess } from '@/features/network/NetworkAccessGuard';
import { FeedbackProvider, useFeedback } from '@/components/ui/FeedbackProvider';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { restoreBackendSession } from '@/services/api/authApi';

SplashScreen.preventAutoHideAsync().catch(() => {});

export function getHomeRouteForRole(role: Role): string {
  switch (role) {
    case 'cto':
      return '/(cto)';
    case 'manager':
      return '/(manager)';
    case 'team_lead':
      return '/(team-lead)';
    case 'member':
      return '/(member)';
  }
}

function RootNavigator() {
  const hydrated = useAppStore((s) => s.hydrated);
  const hydrate = useAppStore((s) => s.hydrate);
  const activeUserId = useAppStore((s) => s.activeUserId);
  const setBackendAuthenticatedActor = useAppStore((s) => s.setBackendAuthenticatedActor);
  const employees = useAppStore((s) => s.employees);
  const segments = useSegments();
  const { isDark, colors } = useTheme();
  const { state: networkState, isChecking } = useNetworkAccess();
  const { showToast } = useFeedback();
  const persistenceWarning = useAppStore((s) => s.persistenceWarning);
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);

  useEffect(() => {
    if (!persistenceWarning) return;
    showToast({ type: 'error', title: 'Action Failed', message: persistenceWarning });
    useAppStore.setState({ persistenceWarning: null });
  }, [persistenceWarning, showToast]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const sessionChecked = React.useRef(false);
  useEffect(() => {
    if (activeUserId) sessionChecked.current = true;
    if (sessionChecked.current || !hydrated || networkState !== 'AUTHORIZED_NETWORK' || !isBackendApiEnabled() || activeUserId) return;
    let active = true;
    void restoreBackendSession().then(actor => {
      if (active) sessionChecked.current = true;
      if (active && actor && !useAppStore.getState().activeUserId) setBackendAuthenticatedActor(actor, true);
    }).catch(() => {
      if (active) showToast({ type: 'error', title: 'Session unavailable', message: 'Please sign in again.' });
    });
    return () => { active = false; };
  }, [hydrated, networkState, activeUserId, setBackendAuthenticatedActor, showToast]);

  useEffect(() => {
    if (hydrated) {
      SplashScreen.hideAsync().catch(() => {});
      const timer = setTimeout(() => setShowSplashOverlay(false), 900);
      return () => clearTimeout(timer);
    }
  }, [hydrated]);

  // Intranet + Authentication + Role-restricted route guard
  useEffect(() => {
    if (!hydrated || isChecking) return;
    const activeUser = employees.find((e) => e.id === activeUserId);
    const decision = evaluateRouteAccess({
      networkState,
      hasActiveSession: Boolean(activeUser),
      userRole: activeUser?.role,
      topSegment: segments[0],
      subSegment: segments.at(1),
    });
    if (!decision.allowed && decision.redirectTo) {
      router.replace(decision.redirectTo as never);
    }
  }, [hydrated, isChecking, networkState, activeUserId, employees, segments]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(network)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(cto)" />
        <Stack.Screen name="(manager)" />
        <Stack.Screen name="(team-lead)" />
        <Stack.Screen name="(member)" />
        <Stack.Screen name="task/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="task/create" options={{ presentation: 'modal' }} />
        <Stack.Screen name="team/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="project/manage" options={{ presentation: 'card' }} />
        <Stack.Screen name="employee/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin/index" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin/provision" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin/audit" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin/settings" options={{ presentation: 'card' }} />
        <Stack.Screen name="notifications" options={{ presentation: 'modal' }} />
      </Stack>

      {showSplashOverlay ? (
        <Animated.View
          entering={FadeIn.duration(250)}
          exiting={FadeOut.duration(350)}
          style={StyleSheet.absoluteFill}
          pointerEvents="none">
          <LinearGradient colors={['#171513', '#271C15', '#5B280C']} style={styles.splashContainer}>
            <View style={styles.splashLogo}>
              <WorkPulseLogo gradientId="splashFold" size={44} showWordmark={false} />
            </View>
            <Text style={styles.splashTitle}>WorkPulse</Text>
            <Text style={styles.splashSubtitle}>Enterprise Task & Delivery Intelligence</Text>
          </LinearGradient>
        </Animated.View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={workpulseQueryClient}>
          <NetworkAccessProvider>
            <FeedbackProvider>
              <RootNavigator />
            </FeedbackProvider>
          </NetworkAccessProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  splashLogo: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  splashTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  splashSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.8)',
    marginTop: 6,
  },
});
