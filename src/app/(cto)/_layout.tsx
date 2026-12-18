import React from 'react';
import { Tabs } from 'expo-router';
import { BarChart3, CheckSquare, Home, User, Users } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { NavigationGlass, NavItemConfig, ResponsiveAppShell } from '@/components/navigation/ResponsiveAppShell';
import { ICON_SIZES } from '@/theme/tokens';

const CTO_NAV_ITEMS: NavItemConfig[] = [
  { name: 'index', label: 'Executive Overview', href: '/(cto)', group: 'Workspace', icon: (c, s) => <Home size={s} color={c} /> },
  { name: 'teams', label: 'Teams & Org', href: '/(cto)/teams', group: 'Operations', icon: (c, s) => <Users size={s} color={c} /> },
  { name: 'tasks', label: 'Company Tasks', href: '/(cto)/tasks', group: 'Operations', icon: (c, s) => <CheckSquare size={s} color={c} /> },
  { name: 'reports', label: 'Reports & Analytics', href: '/(cto)/reports', group: 'Operations', icon: (c, s) => <BarChart3 size={s} color={c} /> },
  { name: 'profile', label: 'Profile & Settings', href: '/(cto)/profile', group: 'Account', icon: (c, s) => <User size={s} color={c} /> },
];

export default function CTOTabsLayout() {
  const { colors } = useTheme();
  const { isTabletOrDesktop } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <ResponsiveAppShell navItems={CTO_NAV_ITEMS} profileHref="/(cto)/profile">
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarBackground: () => <NavigationGlass />,
          tabBarStyle: isTabletOrDesktop
            ? { display: 'none' }
            : {
                backgroundColor: 'transparent',
                borderTopColor: colors.border,
                borderTopWidth: 1,
                height: 62 + bottomPad,
                marginHorizontal: 8,
                marginBottom: 6,
                borderRadius: 24,
                borderWidth: 1,
                borderColor: colors.border,
                boxShadow: '0 3px 18px rgba(48, 29, 15, 0.12)',
                paddingBottom: bottomPad,
                paddingTop: 10,
                elevation: 0,
              },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}>
        <Tabs.Screen name="index" options={{ title: 'Overview', tabBarIcon: ({ color }) => <Home size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="teams" options={{ title: 'Teams', tabBarIcon: ({ color }) => <Users size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="tasks" options={{ title: 'Tasks', tabBarIcon: ({ color }) => <CheckSquare size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="reports" options={{ title: 'Reports', tabBarIcon: ({ color }) => <BarChart3 size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <User size={ICON_SIZES.lg} color={color} /> }} />
      </Tabs>
    </ResponsiveAppShell>
  );
}
