import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { CheckCircle2, Clock, RotateCcw, ShieldCheck } from 'lucide-react-native';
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
import { apiRequest, isBackendApiEnabled } from '@/services/api/apiClient';
import { canReviewTask } from '@/permissions/rbac';
import { Task } from '@/types/domain';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

interface ActiveTaskSession {
  id: string;
  task_id: string;
  employee_id: string;
  status: 'active' | 'paused';
  started_at: string;
  accumulated_seconds: number;
}

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return `${Math.max(1, seconds)}s`;
}

export function ReviewsQueueView() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const backendMode = isBackendApiEnabled();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const transitionTaskStatus = useAppStore((s) => s.transitionTaskStatus);

  const actor = employees.find((e) => e.id === activeUserId);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [feedback, setFeedback] = useState('');
  const [activeSessions, setActiveSessions] = useState<ActiveTaskSession[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!backendMode) return;
    let cancelled = false;
    const loadSessions = () => {
      apiRequest<ActiveTaskSession[]>('/work-logs/timer/team-active')
        .then((rows) => {
          if (!cancelled && Array.isArray(rows)) setActiveSessions(rows);
        })
        .catch(() => undefined);
    };
    loadSessions();
    const pollId = setInterval(loadSessions, 20000);
    return () => {
      cancelled = true;
      clearInterval(pollId);
    };
  }, [backendMode]);

  useEffect(() => {
    if (!activeSessions.some((s) => s.status === 'active')) return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [activeSessions]);

  const getLiveSessionSeconds = (taskId: string): { status: 'active' | 'paused'; seconds: number } | null => {
    const sess = activeSessions.find((s) => s.task_id === taskId);
    if (!sess) return null;
    const startedMs = sess.started_at ? new Date(sess.started_at).getTime() : 0;
    const extra =
      sess.status === 'active' && startedMs > 0
        ? Math.max(0, Math.floor((nowMs - startedMs) / 1000))
        : 0;
    return {
      status: sess.status,
      seconds: Number(sess.accumulated_seconds ?? 0) + extra,
    };
  };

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
              {(() => {
                const live = getLiveSessionSeconds(selectedTask.id);
                const checklistSummary =
                  selectedTask.checklist.length > 0
                    ? `Checklist: ${selectedTask.checklist.filter((c) => c.completed).length}/${selectedTask.checklist.length} completed`
                    : 'No checklist items';
                const hoursLabel =
                  selectedTask.actualHours > 0 ? `${selectedTask.actualHours}h logged` : '0h logged';
                return (
                  <>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 6 }]}>
                      {checklistSummary} • {hoursLabel}
                    </Text>
                    {live ? (
                      <View
                        style={[
                          styles.liveTimerBanner,
                          {
                            backgroundColor: live.status === 'active' ? colors.successSoft : colors.warningSoft,
                          },
                        ]}>
                        <Clock
                          size={14}
                          color={live.status === 'active' ? colors.success : colors.warning}
                        />
                        <Text
                          style={[
                            TYPOGRAPHY.captionMedium,
                            {
                              color: live.status === 'active' ? colors.success : colors.warning,
                              flex: 1,
                            },
                          ]}>
                          {live.status === 'active'
                            ? `Live timer still running • ${formatDuration(live.seconds)}`
                            : `Paused timer active • ${formatDuration(live.seconds)}`}
                        </Text>
                      </View>
                    ) : null}
                  </>
                );
              })()}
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
  liveTimerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.sm,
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
