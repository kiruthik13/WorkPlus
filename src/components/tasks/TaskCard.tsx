import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MotionPressable, Avatar, ProgressBar, StatusBadge } from '@/components/ui/Primitives';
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
    <MotionPressable subtle
      onPress={onPress}
      style={[
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: showDivider ? 0 : 1,
          borderRadius: showDivider ? 0 : 18,
          marginBottom: showDivider ? 0 : SPACING.md,
          borderBottomWidth: showDivider ? 1 : 1,
          borderBottomColor: showDivider ? colors.borderSubtle : colors.border,
        },
      ]}>
      <View style={styles.topLine}>
        <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, flexShrink: 1, letterSpacing: 0.25 }]} numberOfLines={1}>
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

      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginTop: 7 }]} numberOfLines={2}>
        {task.title}
      </Text>

      {task.status === 'in_progress' ||
      task.status === 'blocked' ||
      task.status === 'in_review' ||
      task.status === 'rework_required' ||
      task.status === 'completed' ? (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 8 }}>
          <View style={{ flex: 1 }}>
            <ProgressBar
              value={task.status === 'completed' ? 100 : task.progress}
              height={4}
              color={
                task.status === 'completed'
                  ? colors.success
                  : task.status === 'in_review'
                    ? colors.purple
                    : task.status === 'blocked' || task.status === 'rework_required'
                      ? colors.warning
                      : colors.primary
              }
            />
          </View>
          <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
            {task.status === 'completed' ? 100 : task.progress}%
          </Text>
        </View>
      ) : null}
      <View style={styles.bottomLine}>
        <StatusBadge status={task.status} />
        <View style={styles.metaRight}>
          <Text style={[TYPOGRAPHY.caption, { color: overdue ? colors.error : colors.textSecondary, fontVariant: ['tabular-nums'] }]}>
            {overdue ? 'Overdue / ' : ''}{formatHumanDate(task.dueDate)}
          </Text>
          {showAssignee && assignee ? <Avatar name={assignee.name} color={assignee.avatarColor} size={22} /> : null}
        </View>
      </View>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: SPACING.lg,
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
    flexWrap: 'wrap',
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
