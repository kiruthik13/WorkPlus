import React from 'react';
import { format } from 'date-fns';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, Plus } from 'lucide-react-native';
import { router } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useAppStore } from '@/stores/useAppStore';
import { Avatar, MotionPressable, OrangeFill } from '@/components/ui/Primitives';
import { WorkPulseLogo } from '@/components/brand/WorkPulseLogo';

import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export function DashboardHeader({
  dashboard = false,
  title,
  subtitle,
  showCreate = true,
  profileHref,
}: {
  dashboard?: boolean;
  title: string;
  subtitle: string;
  showCreate?: boolean;
  profileHref?: string;
}) {
  const { colors, isDark } = useTheme();
  const { isTabletOrDesktop, isDesktop } = useResponsiveLayout();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const notifications = useAppStore((s) => s.notifications);

  const user = employees.find((e) => e.id === activeUserId);
  const unreadCount = notifications.filter((n) => n.recipientId === activeUserId && !n.isRead).length;

  const fill = colors.accent;
  const buttonInk = isDark ? colors.background : colors.white;
  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const actions = (
    <View style={styles.actions}>
      <MotionPressable
        onPress={() => router.push('/notifications' as never)}
        accessibilityLabel="Notifications"
        hitSlop={6}
        style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Bell size={ICON_SIZES.md} color={colors.text} />
        {unreadCount > 0 ? (
          <View style={[styles.badgeDot, { backgroundColor: colors.error }]}>
            <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
          </View>
        ) : null}
      </MotionPressable>

      {showCreate && (isTabletOrDesktop || user?.role !== 'member' || !dashboard) ? (
        isDesktop ? (
          <MotionPressable
            onPress={() => router.push('/task/create' as never)}
            style={[styles.primaryCta, styles.ctaShadow]}>
            <OrangeFill />
            <View><Plus size={ICON_SIZES.sm} color={buttonInk} /></View>
            <Text style={[TYPOGRAPHY.button, { color: buttonInk }]}>New task</Text>
          </MotionPressable>
        ) : (
          <MotionPressable
            onPress={() => router.push('/task/create' as never)}
            accessibilityLabel="Create task"
            hitSlop={6}
            style={[styles.iconBtn, styles.ctaShadow, { backgroundColor: fill, borderColor: fill }]}>
            <OrangeFill />
            <View><Plus size={ICON_SIZES.md} color={buttonInk} /></View>
          </MotionPressable>
        )
      ) : null}

      {isTabletOrDesktop && !isDesktop && user && profileHref ? (
        <Pressable onPress={() => router.replace(profileHref as never)} hitSlop={6}>
          <Avatar name={user.name} color={user.avatarColor} size={38} />
        </Pressable>
      ) : null}
    </View>
  );

  if (!dashboard) return (
    <View style={styles.container}>
      <View style={styles.titleWrap}>
        <Text accessibilityRole="header" style={[TYPOGRAPHY.pageTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      {actions}
    </View>
  );

  return (
    <Animated.View entering={FadeInDown.duration(240)} style={{ marginBottom: SPACING.xl }}>
      <View style={[styles.container, { borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 12, marginBottom: 18 }]}>
        {isDesktop ? (
          <Text style={[TYPOGRAPHY.subtitle, { color: colors.text }]}>{format(now, 'EEEE, MMM d')}</Text>
        ) : <WorkPulseLogo size={24} accentColor={colors.accent} textColor={colors.text} />}
        {actions}
      </View>
      <Text accessibilityRole="header" style={[TYPOGRAPHY.pageTitle, { fontSize: isDesktop ? 40 : 27, lineHeight: isDesktop ? 48 : 34, fontWeight: '800', color: colors.text }]}>
        {user ? `${greeting}, ${user.name.split(' ')[0]}` : title}
      </Text>
      <Text style={[TYPOGRAPHY.body, { fontSize: isDesktop ? 17 : 14, lineHeight: 23, color: colors.textSecondary, marginTop: 3 }]}>
        {user?.role === 'cto' ? "Here's your delivery overview." : user?.role === 'manager' ? "Here's how your teams are doing." : subtitle}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  titleWrap: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaShadow: { zIndex: 0, boxShadow: '0 4px 12px rgba(223, 72, 0, 0.21)' },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.lg,
  },
  badgeDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
});
