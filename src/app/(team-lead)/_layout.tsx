import React from 'react';
import { Tabs } from 'expo-router';
import { CheckSquare, ClipboardCheck, Home, User, Users } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { NavItemConfig, ResponsiveAppShell } from '@/components/navigation/ResponsiveAppShell';
import { ICON_SIZES } from '@/theme/tokens';

const TEAM_LEAD_NAV_ITEMS: NavItemConfig[] = [
  { name: 'index', label: 'Team Workspace', href: '/(team-lead)', group: 'Workspace', icon: (c, s) => <Home size={s} color={c} /> },
  { name: 'tasks', label: 'Team Tasks', href: '/(team-lead)/tasks', group: 'Operations', icon: (c, s) => <CheckSquare size={s} color={c} /> },
  { name: 'team', label: 'Members', href: '/(team-lead)/team', group: 'Operations', icon: (c, s) => <Users size={s} color={c} /> },
  { name: 'reviews', label: 'Review Queue', href: '/(team-lead)/reviews', group: 'Operations', icon: (c, s) => <ClipboardCheck size={s} color={c} /> },
  { name: 'profile', label: 'Profile & Settings', href: '/(team-lead)/profile', group: 'Account', icon: (c, s) => <User size={s} color={c} /> },
];

export default function TeamLeadTabsLayout() {
  const { colors } = useTheme();
  const { isTabletOrDesktop } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <ResponsiveAppShell navItems={TEAM_LEAD_NAV_ITEMS} profileHref="/(team-lead)/profile">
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
        <Tabs.Screen name="tasks" options={{ title: 'Tasks', tabBarIcon: ({ color }) => <CheckSquare size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="team" options={{ title: 'Team', tabBarIcon: ({ color }) => <Users size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="reviews" options={{ title: 'Reviews', tabBarIcon: ({ color }) => <ClipboardCheck size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <User size={ICON_SIZES.lg} color={color} /> }} />
      </Tabs>
    </ResponsiveAppShell>
  );
}
