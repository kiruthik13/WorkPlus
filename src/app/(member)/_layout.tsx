import { View } from 'react-native';
import React from 'react';
import { Tabs } from 'expo-router';
import { Calendar, CheckSquare, Home, Plus, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { NavigationGlass, NavItemConfig, ResponsiveAppShell } from '@/components/navigation/ResponsiveAppShell';
import { ICON_SIZES } from '@/theme/tokens';

const MEMBER_NAV_ITEMS: NavItemConfig[] = [
  { name: 'index', label: 'Focus Mode', href: '/(member)', group: 'Workspace', icon: (c, s) => <Home size={s} color={c} /> },
  { name: 'my-tasks', label: 'My Tasks', href: '/(member)/my-tasks', group: 'Workspace', icon: (c, s) => <CheckSquare size={s} color={c} /> },
  { name: 'create', label: 'New Task', href: '/(member)/create', group: 'Operations', icon: (c, s) => <Plus size={s} color={c} /> },
  { name: 'calendar', label: 'Calendar', href: '/(member)/calendar', group: 'Operations', icon: (c, s) => <Calendar size={s} color={c} /> },
  { name: 'profile', label: 'Profile & Settings', href: '/(member)/profile', group: 'Account', icon: (c, s) => <User size={s} color={c} /> },
];

export default function MemberTabsLayout() {
  const { colors } = useTheme();
  const { isTabletOrDesktop } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <ResponsiveAppShell navItems={MEMBER_NAV_ITEMS} profileHref="/(member)/profile">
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
        <Tabs.Screen name="my-tasks" options={{ title: 'My Tasks', tabBarIcon: ({ color }) => <CheckSquare size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="create" options={{ title: 'Create', tabBarShowLabel: false, tabBarIcon: () => <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}><Plus size={25} color={colors.white} /></View> }} />
        <Tabs.Screen name="calendar" options={{ title: 'Calendar', tabBarIcon: ({ color }) => <Calendar size={ICON_SIZES.lg} color={color} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <User size={ICON_SIZES.lg} color={color} /> }} />
      </Tabs>
    </ResponsiveAppShell>
  );
}
