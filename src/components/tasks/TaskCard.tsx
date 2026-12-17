import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, StatusBadge } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { Employee, Project, Task } from '@/types/domain';
import { SPACING, TYPOGRAPHY } from '@/theme/tokens';
import { isTaskOverdue } from '@/features/analytics/analyticsEngine';
import { PRIORITY_LABELS } from '@/constants/labels';
import { formatHumanDate } from '@/utils/formatters';

export function TaskCard({
  task,
  assignee,
  project,
  onPress,
  showDivider = false,
  showAssignee = true,
}: {
  task: Task;
  assignee?: Employee;
  project?: Project;
  onPress: () => void;
  compact?: boolean;
  showDivider?: boolean;
  showAssignee?: boolean;
}) {
  const { colors } = useTheme();
  const overdue = isTaskOverdue(task);
  const showPriority = task.priority === 'critical' || task.priority === 'high';
  const priorityColor = task.priority === 'critical' ? colors.error : colors.warning;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: showDivider ? 0 : 1,
          borderRadius: showDivider ? 0 : 14,
          marginBottom: showDivider ? 0 : SPACING.md,
          borderBottomWidth: showDivider ? 1 : 1,
          borderBottomColor: showDivider ? colors.borderSubtle : colors.border,
        },
        pressed && { opacity: 0.85 },
      ]}>
      <View style={styles.topLine}>
        <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]} numberOfLines={1}>
          {task.code}
          {project ? ` · ${project.name}` : ''}
        </Text>
        {showPriority ? (
          <View style={styles.priorityWrap}>
            <View style={[styles.priorityDot, { backgroundColor: priorityColor }]} />
            <Text style={[TYPOGRAPHY.micro, { color: priorityColor }]}>{PRIORITY_LABELS[task.priority]}</Text>
          </View>
        ) : null}
      </View>

      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginTop: 4 }]} numberOfLines={2}>
        {task.title}
      </Text>

      <View style={styles.bottomLine}>
        <StatusBadge status={task.status} />
        <View style={styles.metaRight}>
          <Text style={[TYPOGRAPHY.caption, { color: overdue ? colors.error : colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
            {formatHumanDate(task.dueDate)}
          </Text>
          {showAssignee && assignee ? <Avatar name={assignee.name} color={assignee.avatarColor} size={22} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priorityWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  priorityDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    gap: 8,
  },
  metaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
