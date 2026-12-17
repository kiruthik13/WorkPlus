import React from 'react';
import { Tabs } from 'expo-router';
import { BarChart3, Briefcase, Home, User, Users } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { NavItemConfig, ResponsiveAppShell } from '@/components/navigation/ResponsiveAppShell';
import { ICON_SIZES } from '@/theme/tokens';

const MANAGER_NAV_ITEMS: NavItemConfig[] = [
  { name: 'index', label: 'Management Hub', href: '/(manager)', group: 'Workspace', icon: (c, s) => <Home size={s} color={c} /> },
  { name: 'my-work', label: 'My Work', href: '/(manager)/my-work', group: 'Workspace', icon: (c, s) => <Briefcase size={s} color={c} /> },
  { name: 'teams', label: 'Teams & People', href: '/(manager)/teams', group: 'Operations', icon: (c, s) => <Users size={s} color={c} /> },
  { name: 'reports', label: 'Reports', href: '/(manager)/reports', group: 'Operations', icon: (c, s) => <BarChart3 size={s} color={c} /> },
  { name: 'profile', label: 'Profile & Settings', href: '/(manager)/profile', group: 'Account', icon: (c, s) => <User size={s} color={c} /> },
];

export default function ManagerTabsLayout() {
  const { colors } = useTheme();
  const { isTabletOrDesktop } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <ResponsiveAppShell navItems={MANAGER_NAV_ITEMS} profileHref="/(manager)/profile">
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: isTabletOrDesktop
            ? { display: 'none' }
            : {
                backgroundColor: colors.tabBarBg,
                borderTopColor: colors.border,
                borderTopWidth: 1,
                height: 54 + bottomPad,
                paddingBottom: bottomPad,
                paddingTop: 6,
                elevation: 0,
              },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}>
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <Home size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="my-work" options={{ title: 'My Work', tabBarIcon: ({ color }) => <Briefcase size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="teams" options={{ title: 'Teams', tabBarIcon: ({ color }) => <Users size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="reports" options={{ title: 'Reports', tabBarIcon: ({ color }) => <BarChart3 size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <User size={ICON_SIZES.lg} color={color} /> }} />
      </Tabs>
    </ResponsiveAppShell>
  );
}
