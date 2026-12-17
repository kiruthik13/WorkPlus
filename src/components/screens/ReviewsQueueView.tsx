import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react-native';
import { differenceInHours, parseISO } from 'date-fns';
import {
  Avatar,
  Badge,
  BottomSheetModal,
  Card,
  EmptyState,
  ListRow,
  PrimaryButton,
  ScreenContainer,
} from '@/components/ui/Primitives';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { canReviewTask } from '@/permissions/rbac';
import { Task } from '@/types/domain';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export function ReviewsQueueView() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const transitionTaskStatus = useAppStore((s) => s.transitionTaskStatus);

  const actor = employees.find((e) => e.id === activeUserId);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [feedback, setFeedback] = useState('');

  const reviewQueue = useMemo(() => {
    if (!actor) return [];
    return tasks.filter(
      (t) =>
        !t.isArchived &&
        t.status === 'in_review' &&
        canReviewTask(actor, t, employees, teams),
    );
  }, [actor, tasks, employees, teams]);

  const handleApprove = (task: Task) => {
    const res = transitionTaskStatus(task.id, 'completed', {
      feedback: feedback.trim() || 'Approved against acceptance criteria.',
    });
    if (!res.ok) {
      showToast({ type: 'error', title: 'Review Action Blocked', message: res.error ?? 'Unable to approve task.' });
      return;
    }
    setSelectedTask(null);
    setFeedback('');
    showToast({ type: 'success', title: 'Deliverable Approved', message: `${task.code} marked as Completed.` });
  };

  const handleRequestRework = (task: Task) => {
    const res = transitionTaskStatus(task.id, 'rework_required', { feedback });
    if (!res.ok) {
      showToast({ type: 'warning', title: 'Feedback Required', message: res.error ?? 'Please enter rework feedback.' });
      return;
    }
    setSelectedTask(null);
    setFeedback('');
    showToast({ type: 'info', title: 'Rework Requested', message: `${task.code} returned to assignee with feedback.` });
  };

  if (!actor) return null;

  const selectedAssignee = selectedTask ? employees.find((e) => e.id === selectedTask.assigneeId) : undefined;
  const selectedProject = selectedTask ? projects.find((p) => p.id === selectedTask.projectId) : undefined;

  return (
    <ScreenContainer>
      <DashboardHeader title="Reviews" subtitle={`${reviewQueue.length} submission(s) awaiting decision`} />

      {reviewQueue.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck size={24} color={colors.success} />}
          title="All Caught Up"
          description="No team deliverables are currently waiting for your review."
        />
      ) : (
        <Card noPadding>
          {reviewQueue.map((task, idx) => {
            const assignee = employees.find((e) => e.id === task.assigneeId);
            const pendingHours = task.submittedForReviewAt
              ? Math.max(1, differenceInHours(new Date(), parseISO(task.submittedForReviewAt)))
              : 1;

            return (
              <ListRow
                key={task.id}
                left={assignee ? <Avatar name={assignee.name} color={assignee.avatarColor} size={36} /> : undefined}
                title={task.title}
                subtitle={`${task.code} • ${assignee?.name ?? 'Member'} • Pending ${pendingHours}h`}
                right={<Badge label={task.priority.toUpperCase()} tone={task.priority === 'critical' ? 'error' : 'purple'} />}
                onPress={() => {
                  setSelectedTask(task);
                  setFeedback('');
                }}
                showChevron
                showDivider={idx < reviewQueue.length - 1}
              />
            );
          })}
        </Card>
      )}

      {/* Decision-Oriented Review Bottom Sheet */}
      <BottomSheetModal
        visible={Boolean(selectedTask)}
        title={selectedTask ? `Review • ${selectedTask.code}` : 'Review'}
        onClose={() => setSelectedTask(null)}>
        {selectedTask ? (
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>{selectedTask.title}</Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
              {selectedProject?.name} • Submitted by {selectedAssignee?.name}
            </Text>

            <View style={[styles.sectionBox, { backgroundColor: colors.elevatedSurface }]}>
              <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginBottom: 4 }]}>SUBMITTED WORK</Text>
              <Text style={[TYPOGRAPHY.body, { color: colors.text }]}>{selectedTask.description}</Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 6 }]}>
                Checklist: {selectedTask.checklist.filter((c) => c.completed).length}/{selectedTask.checklist.length} completed •{' '}
                {selectedTask.actualHours}h logged
              </Text>
            </View>

            {selectedTask.acceptanceCriteria.length > 0 ? (
              <View style={[styles.sectionBox, { backgroundColor: colors.elevatedSurface }]}>
                <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginBottom: 4 }]}>ACCEPTANCE CRITERIA</Text>
                {selectedTask.acceptanceCriteria.map((ac, idx) => (
                  <Text key={idx} style={[TYPOGRAPHY.caption, { color: colors.text }]}>
                    • {ac}
                  </Text>
                ))}
              </View>
            ) : null}

            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginTop: SPACING.md, marginBottom: 6 }]}>
              Review Feedback (required for rework)
            </Text>
            <TextInput
              value={feedback}
              onChangeText={setFeedback}
              placeholder="Add approval note or rework instructions..."
              placeholderTextColor={colors.textMuted}
              multiline
              style={[
                styles.feedbackInput,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface },
              ]}
            />

            <View style={styles.actionsRow}>
              <PrimaryButton
                title="Request Rework"
                variant="secondary"
                icon={<RotateCcw size={15} color={colors.warning} />}
                onPress={() => handleRequestRework(selectedTask)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Approve"
                icon={<CheckCircle2 size={15} color={colors.white} />}
                onPress={() => handleApprove(selectedTask)}
                style={{ flex: 1 }}
              />
            </View>

            <PrimaryButton
              title="Open Full Task Details"
              variant="tertiary"
              onPress={() => {
                const id = selectedTask.id;
                setSelectedTask(null);
                router.push(`/task/${id}` as never);
              }}
              style={{ marginTop: SPACING.sm }}
            />
          </ScrollView>
        ) : null}
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionBox: {
    padding: SPACING.md,
    borderRadius: RADII.sm,
    marginTop: SPACING.md,
    gap: 2,
  },
  feedbackInput: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: SPACING.md,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
});
