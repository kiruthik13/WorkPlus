import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useAppStore } from '@/stores/useAppStore';
import { Avatar } from '@/components/ui/Primitives';
import { WorkPulseLogo } from '@/components/brand/WorkPulseLogo';
import { ROLE_SHORT_LABELS } from '@/constants/labels';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export interface NavItemConfig {
  name: string;
  label: string;
  href: string;
  group: 'Workspace' | 'Operations' | 'Account';
  icon: (color: string, size: number) => React.ReactNode;
}

export function ResponsiveAppShell({
  children,
  navItems,
  profileHref,
}: {
  children: React.ReactNode;
  navItems: NavItemConfig[];
  profileHref: string;
}) {
  const { colors } = useTheme();
  const { isTabletOrDesktop, isTablet } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  const user = employees.find((e) => e.id === activeUserId);

  // Mobile: render children directly (Tabs bottom bar handles navigation)
  if (!isTabletOrDesktop) {
    return <View style={{ flex: 1 }}>{children}</View>;
  }

  const effectiveCollapsed = isTablet ? true : collapsed;
  const sidebarWidth = effectiveCollapsed ? 72 : 244;

  const isActiveRoute = (item: NavItemConfig) => {
    if (item.name === 'index') {
      return pathname === '/' || pathname === item.href || pathname.endsWith('/index');
    }
    return pathname.includes(`/${item.name}`);
  };

  const groups: NavItemConfig['group'][] = ['Workspace', 'Operations', 'Account'];

  return (
    <View style={[styles.shell, { backgroundColor: colors.background }]}>
      {/* Midnight Navigation Sidebar */}
      <View
        style={[
          styles.sidebar,
          {
            width: sidebarWidth,
            backgroundColor: colors.sidebarBg,
            paddingTop: Math.max(SPACING.xl, insets.top + 12),
            paddingBottom: Math.max(SPACING.lg, insets.bottom + 12),
          },
        ]}>
        {/* Brand + Collapse */}
        <View style={[styles.brandRow, effectiveCollapsed && { justifyContent: 'center' }]}>
          <WorkPulseLogo
            size={28}
            showWordmark={!effectiveCollapsed}
            textColor={colors.sidebarText}
            accentColor={colors.primary}
          />
          {!isTablet ? (
            <Pressable
              onPress={() => setCollapsed((v) => !v)}
              hitSlop={8}
              accessibilityLabel={effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={[styles.collapseBtn, effectiveCollapsed && { marginTop: 12 }]}>
              {effectiveCollapsed ? (
                <PanelLeftOpen size={ICON_SIZES.md} color={colors.sidebarMuted} />
              ) : (
                <PanelLeftClose size={ICON_SIZES.md} color={colors.sidebarMuted} />
              )}
            </Pressable>
          ) : null}
        </View>

        {/* Grouped Navigation */}
        <View style={styles.navList}>
          {groups.map((grp) => {
            const items = navItems.filter((i) => i.group === grp);
            if (items.length === 0) return null;
            return (
              <View key={grp} style={styles.navGroup}>
                {!effectiveCollapsed ? (
                  <Text style={[styles.groupLabel, { color: colors.sidebarMuted }]}>{grp.toUpperCase()}</Text>
                ) : null}
                {items.map((item) => {
                  const active = isActiveRoute(item);
                  return (
                    <Pressable
                      key={item.name}
                      onPress={() => router.replace(item.href as never)}
                      style={({ pressed }) => [
                        styles.navItem,
                        effectiveCollapsed && styles.navItemCollapsed,
                        active && { backgroundColor: colors.primary },
                        !active && pressed && { backgroundColor: colors.sidebarSurface },
                      ]}>
                      {item.icon(active ? '#FFFFFF' : colors.sidebarMuted, ICON_SIZES.md)}
                      {!effectiveCollapsed ? (
                        <Text
                          style={[
                            TYPOGRAPHY.bodyMedium,
                            { color: active ? '#FFFFFF' : colors.sidebarMuted, fontWeight: active ? '600' : '500' },
                          ]}
                          numberOfLines={1}>
                          {item.label}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </View>

        {/* Bottom User Profile */}
        {user ? (
          <Pressable
            onPress={() => router.replace(profileHref as never)}
            style={({ pressed }) => [
              styles.userCard,
              { backgroundColor: colors.sidebarSurface },
              effectiveCollapsed && { justifyContent: 'center', paddingHorizontal: 8 },
              pressed && { opacity: 0.85 },
            ]}>
            <Avatar name={user.name} color={user.avatarColor} size={34} />
            {!effectiveCollapsed ? (
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.sidebarText }]} numberOfLines={1}>
                  {user.name}
                </Text>
                <Text style={[TYPOGRAPHY.micro, { color: colors.sidebarMuted }]} numberOfLines={1}>
                  {ROLE_SHORT_LABELS[user.role]}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </View>

      {/* Main Content Area */}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    paddingHorizontal: SPACING.md,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    paddingHorizontal: 4,
    marginBottom: SPACING.xxl,
  },
  collapseBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navList: {
    flex: 1,
    gap: SPACING.lg,
  },
  navGroup: {
    gap: 4,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    minHeight: 42,
  },
  navItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADII.md,
  },
  content: {
    flex: 1,
  },
});
