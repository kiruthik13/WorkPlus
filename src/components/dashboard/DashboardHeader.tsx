import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, Plus } from 'lucide-react-native';
import { router } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useAppStore } from '@/stores/useAppStore';
import { Avatar } from '@/components/ui/Primitives';
import { WorkPulseLogo } from '@/components/brand/WorkPulseLogo';
import { NetworkStatusIndicator } from '@/components/network/NetworkStatusIndicator';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export function DashboardHeader({
  title,
  subtitle,
  showCreate = true,
  profileHref,
}: {
  title: string;
  subtitle: string;
  showCreate?: boolean;
  profileHref?: string;
}) {
  const { colors } = useTheme();
  const { isTabletOrDesktop, isDesktop } = useResponsiveLayout();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const notifications = useAppStore((s) => s.notifications);

  const user = employees.find((e) => e.id === activeUserId);
  const unreadCount = notifications.filter((n) => n.recipientId === activeUserId && !n.isRead).length;

  return (
    <View style={[styles.container, isDesktop && styles.containerDesktop]}>
      <View style={styles.left}>
        {!isTabletOrDesktop ? (
          <WorkPulseLogo size={34} showWordmark={false} accentColor={colors.primary} />
        ) : null}
        <View style={styles.titleWrap}>
          <Text style={[isDesktop ? TYPOGRAPHY.pageTitle : TYPOGRAPHY.screenTitle, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {isTabletOrDesktop ? <NetworkStatusIndicator /> : null}

        <Pressable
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
        </Pressable>

        {showCreate ? (
          isDesktop ? (
            <Pressable
              onPress={() => router.push('/task/create' as never)}
              style={({ pressed }) => [
                styles.primaryCta,
                { backgroundColor: pressed ? colors.primaryDark : colors.primary },
              ]}>
              <Plus size={ICON_SIZES.sm} color={colors.white} />
              <Text style={[TYPOGRAPHY.button, { color: colors.white }]}>Create Task</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push('/task/create' as never)}
              accessibilityLabel="Create task"
              hitSlop={6}
              style={[styles.iconBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}>
              <Plus size={ICON_SIZES.md} color={colors.white} />
            </Pressable>
          )
        ) : null}

        {isTabletOrDesktop && user && profileHref ? (
          <Pressable onPress={() => router.replace(profileHref as never)} hitSlop={6}>
            <Avatar name={user.name} color={user.avatarColor} size={38} />
          </Pressable>
        ) : null}
      </View>
    </View>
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
  containerDesktop: {
    paddingTop: SPACING.sm,
    marginBottom: SPACING.xxxl,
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
    width: 40,
    height: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.md,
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
