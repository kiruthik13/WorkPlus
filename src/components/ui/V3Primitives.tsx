import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { MotionPressable, Avatar, ProgressBar, StatusBadge } from '@/components/ui/Primitives';
import { Employee, Project, Task } from '@/types/domain';
import { formatDurationHours, formatHumanDate } from '@/utils/formatters';
import { isTaskOverdue } from '@/features/analytics/analyticsEngine';
import { PRIORITY_LABELS } from '@/constants/labels';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

/**
 * Compact, scannable task row:
 * - Natural 2-line title wrapping
 * - Compact code + project context
 * - Human-friendly due date
 * - Assignee avatar shown ONLY when showAssignee=true (avoid repeating own avatar)
 */
export function CompactTaskRow({
  task,
  project,
  assignee,
  showAssignee = false,
  onPress,
  showDivider = true,
}: {
  task: Task;
  project?: Project;
  assignee?: Employee;
  showAssignee?: boolean;
  onPress: () => void;
  showDivider?: boolean;
}) {
  const { colors } = useTheme();
  const overdue = isTaskOverdue(task);
  const showPriority = task.priority === 'critical' || task.priority === 'high';
  const priorityColor = task.priority === 'critical' ? colors.error : colors.warning;

  return (
    <MotionPressable subtle
      onPress={onPress}
      style={[
        styles.taskRow,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
      ]}>
      <View style={styles.taskTopMeta}>
        <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, flexShrink: 1, letterSpacing: 0.25 }]} numberOfLines={1}>
          {task.code}
          {project ? ` · ${project.name}` : ''}
        </Text>
        {showPriority ? (
          <View style={styles.inlineRow}>
            <View style={[styles.dot6, { backgroundColor: priorityColor }]} />
            <Text style={[TYPOGRAPHY.micro, { color: priorityColor }]}>{PRIORITY_LABELS[task.priority]}</Text>
          </View>
        ) : null}
      </View>

      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginTop: 7 }]} numberOfLines={2}>
        {task.title}
      </Text>

      {task.status === 'in_progress' || task.status === 'blocked' ? (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 8 }}>
          <View style={{ flex: 1 }}>
            <ProgressBar value={task.progress} height={4} color={task.status === 'blocked' ? colors.warning : colors.primary} />
          </View>
          <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>{task.progress}%</Text>
        </View>
      ) : null}
      <View style={styles.taskFooter}>
        <StatusBadge status={task.status} />
        <View style={styles.inlineRow}>
          <Text
            style={[
              TYPOGRAPHY.micro,
              { color: overdue ? colors.error : colors.textSecondary, fontVariant: ['tabular-nums'] },
            ]}>
            {overdue ? 'Overdue / ' : ''}{formatHumanDate(task.dueDate)}
          </Text>
          {showAssignee && assignee ? (
            <Avatar name={assignee.name} color={assignee.avatarColor} size={22} />
          ) : null}
        </View>
      </View>
    </MotionPressable>
  );
}

/**
 * Decision-oriented action row for pending reviews, blockers, and escalations.
 * Wraps titles and reasons naturally instead of aggressively truncating.
 */
export function ActionQueueRow({
  code,
  title,
  reason,
  tone = 'warning',
  rightLabel,
  onPress,
  showDivider = true,
}: {
  code: string;
  title: string;
  reason: string;
  tone?: 'info' | 'warning' | 'error';
  rightLabel?: string;
  onPress: () => void;
  showDivider?: boolean;
}) {
  const { colors } = useTheme();
  const dotColor = tone === 'error' ? colors.error : tone === 'warning' ? colors.warning : colors.primary;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
        pressed && { backgroundColor: colors.elevatedSurface },
      ]}>
      <View style={[styles.dot8, { backgroundColor: dotColor, marginTop: 6 }]} />
      <View style={styles.flex}>
        <View style={styles.rowBetween}>
          <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>{code}</Text>
          {rightLabel ? (
            <Text style={[TYPOGRAPHY.micro, { color: dotColor }]}>{rightLabel}</Text>
          ) : null}
        </View>
        <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginTop: 2 }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={3}>
          {reason}
        </Text>
      </View>
      <ChevronRight size={16} color={colors.textMuted} style={{ marginTop: 4 }} />
    </Pressable>
  );
}

/**
 * Explicit Team Capacity row with Team Lead, member count, active tasks, and labelled Utilization %.
 */
export function TeamCapacityRow({
  teamName,
  leadName,
  memberCount,
  activeTasksCount,
  utilizationPct,
  isOverallocated,
  readOnly = false,
  onPress,
  showDivider = true,
}: {
  teamName: string;
  leadName: string;
  memberCount: number;
  activeTasksCount: number;
  utilizationPct: number;
  isOverallocated?: boolean;
  readOnly?: boolean;
  onPress: () => void;
  showDivider?: boolean;
}) {
  const { colors } = useTheme();
  const barColor = isOverallocated || utilizationPct > 95 ? colors.error : utilizationPct > 80 ? colors.warning : colors.primary;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.capacityRow,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
        pressed && { backgroundColor: colors.elevatedSurface },
      ]}>
      <View style={styles.rowBetween}>
        <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]} numberOfLines={1}>
          {teamName}
        </Text>
        <Text style={[TYPOGRAPHY.captionMedium, { color: barColor, fontVariant: ['tabular-nums'] }]}>
          Utilization: {utilizationPct}%
        </Text>
      </View>
      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={1}>
        Lead: {leadName} · {memberCount} members · {activeTasksCount} active
        {readOnly ? ' · Read-only' : ''}
      </Text>
      <View style={{ marginTop: 8 }}>
        <ProgressBar value={utilizationPct} color={barColor} height={5} />
      </View>
    </Pressable>
  );
}

/**
 * Linear/Notion-style compact property selector row (48dp min-height).
 */
export function TaskPropertyRow({
  icon,
  label,
  value,
  onPress,
  showDivider = true,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onPress?: () => void;
  showDivider?: boolean;
}) {
  const { colors } = useTheme();
  const inner = (
    <View
      style={[
        styles.propRow,
        showDivider && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
      ]}>
      <View style={styles.inlineRow}>
        {icon}
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.textSecondary }]}>{label}</Text>
      </View>
      <View style={[styles.inlineRow, { flex: 1, justifyContent: 'flex-end' }]}>
        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text, textAlign: 'right' }]} numberOfLines={1}>
          {value}
        </Text>
        {onPress ? <ChevronRight size={16} color={colors.textMuted} /> : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [pressed && { backgroundColor: colors.elevatedSurface }]}>
        {inner}
      </Pressable>
    );
  }
  return inner;
}

/**
 * Compact stat pill strip for Focus Mode / Lead overview (non-table, open hierarchy).
 */
export function FocusStatStrip({
  items,
}: {
  items: { label: string; value: string | number; tone?: 'neutral' | 'primary' | 'warning' | 'error' | 'success'; onPress?: () => void }[];
}) {
  const { colors } = useTheme();
  const getColor = (tone?: 'neutral' | 'primary' | 'warning' | 'error' | 'success') => {
    switch (tone) {
      case 'primary':
        return colors.primary;
      case 'warning':
        return colors.warning;
      case 'error':
        return colors.error;
      case 'success':
        return colors.success;
      default:
        return colors.text;
    }
  };

  return (
    <View style={styles.statStrip}>
      {items.map((item, idx) => (
        <Pressable
          key={idx}
          onPress={item.onPress}
          disabled={!item.onPress}
          style={({ pressed }) => [
            styles.statItem,
            { flexBasis: items.length === 3 ? 88 : 132 },
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && item.onPress && { opacity: 0.85 },
          ]}>
          <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: getColor(item.tone), marginBottom: 8 }} />
          <Text style={[TYPOGRAPHY.h2, { color: getColor(item.tone), fontVariant: ['tabular-nums'] }]}>
            {item.value}
          </Text>
          <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary, marginTop: 2 }]} numberOfLines={2}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function FocusTaskCard({
  task,
  projectName,
  reasonLabel,
  timerFormatted,
  isTimerActive,
  onOpenTask,
  actions,
}: {
  task: Task;
  projectName: string;
  reasonLabel: string;
  timerFormatted: string;
  isTimerActive: boolean;
  onOpenTask: () => void;
  actions: React.ReactNode;
}) {
  const { colors } = useTheme();
  const overdue = isTaskOverdue(task);

  return (
    <View style={[styles.focusCard, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
      <View style={styles.rowBetween}>
        <View style={[styles.reasonPill, { backgroundColor: colors.primarySoft }]}>
          <Text style={[TYPOGRAPHY.micro, { color: colors.primary }]}>{reasonLabel}</Text>
        </View>
        <Text
          style={[
            TYPOGRAPHY.sectionHeading,
            { color: isTimerActive ? colors.primary : colors.textSecondary, fontVariant: ['tabular-nums'] },
          ]}>
          {timerFormatted}
        </Text>
      </View>

      <Pressable onPress={onOpenTask} style={{ marginTop: SPACING.md }}>
        <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>
          {task.code} · {projectName}
        </Text>
        <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginTop: 4 }]}>
          {task.title}
        </Text>
      </Pressable>

      <View style={[styles.focusMetaRow, { borderTopColor: colors.borderSubtle }]}>
        <StatusBadge status={task.status} />
        <Text style={[TYPOGRAPHY.caption, { color: overdue ? colors.error : colors.textSecondary }]}>
          Due {formatHumanDate(task.dueDate)} · Logged {formatDurationHours(task.actualHours)}
        </Text>
      </View>

      <View style={{ marginTop: SPACING.lg }}>{actions}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  taskRow: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  taskTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskFooter: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    gap: 8,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot6: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dot8: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  capacityRow: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  propRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    minHeight: 50,
    gap: SPACING.md,
  },
  statStrip: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  statItem: {
    flexGrow: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
  },
  focusCard: {
    borderWidth: 1.5,
    borderRadius: RADII.xl,
    padding: SPACING.lg,
  },
  reasonPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  focusMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
  },
});
