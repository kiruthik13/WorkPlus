import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Bell, CheckCheck } from 'lucide-react-native';
import { Card, EmptyState, ScreenContainer } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useAppStore } from '@/stores/useAppStore';
import { NotificationCategory } from '@/types/domain';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const notifications = useAppStore((s) => s.notifications);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead);

  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');

  const myNotifications = useMemo(
    () =>
      notifications
        .filter((n) => n.recipientId === activeUserId)
        .filter((n) => (categoryFilter === 'all' ? true : n.category === categoryFilter)),
    [notifications, activeUserId, categoryFilter],
  );

  const unreadCount = myNotifications.filter((n) => !n.isRead).length;

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>Notifications</Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>{unreadCount} unread</Text>
        </View>
        {unreadCount > 0 ? (
          <Pressable
            onPress={markAllNotificationsRead}
            hitSlop={6}
            style={[styles.markBtn, { backgroundColor: colors.primarySoft }]}>
            <CheckCheck size={14} color={colors.primary} />
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>Mark All Read</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {(
          ['all', 'assignment', 'review_request', 'rework', 'blocker', 'deadline', 'workload', 'project_risk'] as const
        ).map((cat) => {
          const active = categoryFilter === cat;
          const label = cat === 'all' ? 'All' : cat.replace('_', ' ');
          return (
            <Pressable
              key={cat}
              onPress={() => setCategoryFilter(cat)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}>
              <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.textSecondary }]}>
                {label.charAt(0).toUpperCase() + label.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {myNotifications.length === 0 ? (
        <EmptyState
          icon={<Bell size={22} color={colors.primary} />}
          title="No Notifications"
          description="You are all caught up in this category."
        />
      ) : (
        <Card noPadding>
          {myNotifications.map((n, idx) => {
            const toneColor =
              n.priority === 'critical' ? colors.error : n.priority === 'high' ? colors.warning : colors.primary;
            return (
              <Pressable
                key={n.id}
                onPress={() => {
                  markNotificationRead(n.id);
                  if (n.relatedTaskId) {
                    router.push(`/task/${n.relatedTaskId}` as never);
                  } else if (n.relatedTeamId) {
                    router.push(`/team/${n.relatedTeamId}` as never);
                  }
                }}
                style={({ pressed }) => [
                  styles.notifRow,
                  idx < myNotifications.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  pressed && { backgroundColor: colors.elevatedSurface },
                ]}>
                <View style={[styles.dotWrap]}>
                  <View
                    style={[
                      styles.unreadDot,
                      { backgroundColor: n.isRead ? 'transparent' : toneColor },
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowBetween}>
                    <Text
                      style={[
                        TYPOGRAPHY.cardHeading,
                        { color: n.isRead ? colors.textSecondary : colors.text, flex: 1 },
                      ]}
                      numberOfLines={1}>
                      {n.title}
                    </Text>
                    <Text style={[TYPOGRAPHY.micro, { color: toneColor }]}>
                      {n.category.replace('_', ' ')}
                    </Text>
                  </View>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 3 }]} numberOfLines={2}>
                    {n.message}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.lg },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  markBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.full },
  filterRow: { gap: 8, marginBottom: SPACING.lg },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.full, borderWidth: 1 },
  notifRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.md, padding: SPACING.lg, minHeight: 64 },
  dotWrap: { paddingTop: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
