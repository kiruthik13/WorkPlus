import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Eye,
  GitBranch,
  ImagePlus,
  Link2,
  Lock,
  MessageSquare,
  Paperclip,
  Play,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
  UserPlus,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';
import {
  Avatar,
  Badge,
  BottomSheetModal,
  Card,
  EmptyState,
  ExpandableSection,
  ListRow,
  PrimaryButton,
  PriorityBadge,
  ProgressBar,
  ScreenContainer,
  SegmentedControl,
  StatusBadge,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import {
  canEditTask,
  canReviewTask,
  canViewTask,
  getAuthorizedAssignees,
  getDependencyDisplayInfo,
} from '@/permissions/rbac';
import { calculateDeadlineRisk, getDownstreamBlockedTasks } from '@/features/tasks/dependencies';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { TaskAttachment, TaskStatus } from '@/types/domain';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import {
  deleteTaskAttachmentApi,
  fetchAuthorizedAttachmentDataUri,
  uploadTaskAttachmentApi,
} from '@/services/api/attachmentApi';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const transitionTaskStatus = useAppStore((s) => s.transitionTaskStatus);
  const draft = useAppStore(s => s.editConflicts.find(edit => edit.taskId === id)?.body);
  const discardEdit = useAppStore(s => s.discardEdit);
  const [editVersion, setEditVersion] = useState<number>();
  const updateTask = useAppStore((s) => s.updateTask);
  const toggleChecklistItem = useAppStore((s) => s.toggleChecklistItem);
  const addWorkLog = useAppStore((s) => s.addWorkLog);
  const addTaskComment = useAppStore((s) => s.addTaskComment);
  const addAttachment = useAppStore((s) => s.addAttachment);
  const removeAttachment = useAppStore((s) => s.removeAttachment);
  const reassignTask = useAppStore((s) => s.reassignTask);
  const archiveTask = useAppStore((s) => s.archiveTask);
  const hydrateFromBackend = useAppStore((s) => s.hydrateFromBackend);
  const activeTimer = useAppStore((s) => s.activeTimer);
  const startTimer = useAppStore((s) => s.startTimer);
  const stopAndLogTimer = useAppStore((s) => s.stopAndLogTimer);

  const actor = employees.find((e) => e.id === activeUserId);
  const task = tasks.find((t) => t.id === id);

  const [tab, setTab] = useState<'overview' | 'tree' | 'work' | 'history'>('overview');
  const [reasonModal, setReasonModal] = useState<{ nextStatus: TaskStatus; title: string; placeholder: string } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [reassignSheetVisible, setReassignSheetVisible] = useState(false);
  const [reassignSearch, setReassignSearch] = useState('');

  const [logHours, setLogHours] = useState('2');
  const [logNote, setLogNote] = useState('');
  const [commentText, setCommentText] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [viewerAttachment, setViewerAttachment] = useState<TaskAttachment | null>(null);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [uploadingShot, setUploadingShot] = useState(false);

  const openAttachmentViewer = async (att: TaskAttachment) => {
    setViewerAttachment(att);
    setZoomScale(1);
    setViewerError(null);
    if (att.previewUri) {
      setViewerUri(att.previewUri);
      return;
    }
    if (!isBackendApiEnabled()) {
      setViewerUri(null);
      setViewerError('Preview unavailable for this prototype attachment.');
      return;
    }
    setViewerLoading(true);
    setViewerUri(null);
    try {
      const dataUri = await fetchAuthorizedAttachmentDataUri(att.id);
      setViewerUri(dataUri);
    } catch (err) {
      setViewerError(err instanceof Error ? err.message : 'Unable to load image.');
    } finally {
      setViewerLoading(false);
    }
  };

  const handleAttachScreenshotFromDetail = async () => {
    if (!task || uploadingShot) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast({ type: 'warning', title: 'Permission Needed', message: 'Allow photo library access to attach a screenshot.' });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const fileName = asset.fileName ?? `screenshot_${Date.now()}.jpg`;
    const mime = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const sizeKb = asset.fileSize ? Math.max(1, Math.round(asset.fileSize / 1024)) : 120;
    const note = attachmentName.trim() || undefined;

    if (isBackendApiEnabled()) {
      if (!asset.base64) {
        showToast({ type: 'error', title: 'Upload Error', message: 'Could not read image bytes.' });
        return;
      }
      setUploadingShot(true);
      try {
        await uploadTaskAttachmentApi(
          {
            taskId: task.id,
            fileName,
            contentType: mime,
            contentBase64: asset.base64,
            attachmentType: 'image',
            description: note,
          },
          `detail-att-${Date.now()}`,
        );
        await hydrateFromBackend();
        setAttachmentName('');
        showToast({ type: 'success', title: 'Screenshot Uploaded', message: fileName });
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Upload Failed',
          message: err instanceof Error ? err.message : 'Could not upload screenshot.',
        });
      } finally {
        setUploadingShot(false);
      }
      return;
    }

    addAttachment(task.id, {
      name: fileName,
      sizeLabel: `${sizeKb} KB`,
      type: 'image',
      description: note,
      previewUri: asset.uri,
    });
    setAttachmentName('');
    showToast({ type: 'success', title: 'Screenshot Attached', message: fileName });
  };
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDue, setEditDue] = useState('');
  const [editEst, setEditEst] = useState('');

  const subtasks = useMemo(
    () => (task ? tasks.filter((t) => t.parentTaskId === task.id && !t.isArchived) : []),
    [tasks, task],
  );
  const parentTask = useMemo(
    () => (task?.parentTaskId ? tasks.find((t) => t.id === task.parentTaskId) : undefined),
    [tasks, task],
  );
  const downstreamTasks = useMemo(
    () => (task ? getDownstreamBlockedTasks(task.id, tasks) : []),
    [task, tasks],
  );

  if (!actor || !task) {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Back</Text>
        </Pressable>
        <EmptyState
          icon={<AlertTriangle size={24} color={colors.warning} />}
          title="Task Not Found"
          description="This task may have been removed or reset."
        />
        {/* Full-Screen Screenshot Viewer Modal with Zoom */}
      <Modal
        visible={Boolean(viewerAttachment)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerAttachment(null)}>
        <View style={[styles.viewerBackdrop, { backgroundColor: 'rgba(9, 15, 28, 0.96)' }]}>
          <View style={styles.viewerTopBar}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[TYPOGRAPHY.cardHeading, { color: '#FFFFFF' }]}>
                {viewerAttachment?.name}
              </Text>
              {viewerAttachment?.description ? (
                <Text style={[TYPOGRAPHY.caption, { color: '#CBD5E1', marginTop: 2 }]}>
                  {viewerAttachment.description}
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable onPress={() => setZoomScale((z) => Math.max(1, Number((z - 0.5).toFixed(1))))} hitSlop={8}>
                <ZoomOut size={20} color="#FFFFFF" />
              </Pressable>
              <Text style={[TYPOGRAPHY.captionMedium, { color: '#FFFFFF' }]}>{zoomScale}x</Text>
              <Pressable onPress={() => setZoomScale((z) => Math.min(3, Number((z + 0.5).toFixed(1))))} hitSlop={8}>
                <ZoomIn size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => setViewerAttachment(null)} hitSlop={10}>
                <X size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.viewerScrollContent}
            maximumZoomScale={3}
            minimumZoomScale={1}
            horizontal={zoomScale > 1}>
            {viewerLoading ? (
              <ActivityIndicator size="large" color="#FFFFFF" />
            ) : viewerError ? (
              <Text style={[TYPOGRAPHY.body, { color: '#F87171', textAlign: 'center', padding: 24 }]}>
                {viewerError}
              </Text>
            ) : viewerUri ? (
              <Image
                source={{ uri: viewerUri }}
                resizeMode="contain"
                style={{
                  width: 340 * zoomScale,
                  height: 460 * zoomScale,
                }}
              />
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </ScreenContainer>
    );
  }

  if (!canViewTask(actor, task, employees, teams)) {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Back</Text>
        </Pressable>
        <EmptyState
          icon={<Lock size={24} color={colors.error} />}
          title="Access Restricted"
          description="This task belongs to another team and is isolated by WorkPulse RBAC policies."
        />
        {/* Full-Screen Screenshot Viewer Modal with Zoom */}
      <Modal
        visible={Boolean(viewerAttachment)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerAttachment(null)}>
        <View style={[styles.viewerBackdrop, { backgroundColor: 'rgba(9, 15, 28, 0.96)' }]}>
          <View style={styles.viewerTopBar}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[TYPOGRAPHY.cardHeading, { color: '#FFFFFF' }]}>
                {viewerAttachment?.name}
              </Text>
              {viewerAttachment?.description ? (
                <Text style={[TYPOGRAPHY.caption, { color: '#CBD5E1', marginTop: 2 }]}>
                  {viewerAttachment.description}
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable onPress={() => setZoomScale((z) => Math.max(1, Number((z - 0.5).toFixed(1))))} hitSlop={8}>
                <ZoomOut size={20} color="#FFFFFF" />
              </Pressable>
              <Text style={[TYPOGRAPHY.captionMedium, { color: '#FFFFFF' }]}>{zoomScale}x</Text>
              <Pressable onPress={() => setZoomScale((z) => Math.min(3, Number((z + 0.5).toFixed(1))))} hitSlop={8}>
                <ZoomIn size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => setViewerAttachment(null)} hitSlop={10}>
                <X size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.viewerScrollContent}
            maximumZoomScale={3}
            minimumZoomScale={1}
            horizontal={zoomScale > 1}>
            {viewerLoading ? (
              <ActivityIndicator size="large" color="#FFFFFF" />
            ) : viewerError ? (
              <Text style={[TYPOGRAPHY.body, { color: '#F87171', textAlign: 'center', padding: 24 }]}>
                {viewerError}
              </Text>
            ) : viewerUri ? (
              <Image
                source={{ uri: viewerUri }}
                resizeMode="contain"
                style={{
                  width: 340 * zoomScale,
                  height: 460 * zoomScale,
                }}
              />
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </ScreenContainer>
    );
  }

  const assignee = employees.find((e) => e.id === task.assigneeId);
  const creator = employees.find((e) => e.id === task.creatorId);
  const owner = employees.find((e) => e.id === task.ownerId);
  const project = projects.find((p) => p.id === task.projectId);
  const team = teams.find((t) => t.id === task.owningTeamId);
  const editable = canEditTask(actor, task, employees, teams);
  const reviewable = canReviewTask(actor, task, employees, teams);
  const authorizedAssignees = getAuthorizedAssignees(actor, employees, teams);

  const assigneeWorkload = assignee ? calculateEmployeeWorkload(assignee, tasks) : null;
  const risk = calculateDeadlineRisk(task, assignee, assigneeWorkload?.allocatedRemainingHours ?? 0, tasks);

  const handleTransition = (nextStatus: TaskStatus, reason?: string) => {
    const res = transitionTaskStatus(task.id, nextStatus, { reason, feedback: reason });
    if (!res.ok) {
      showToast({ type: 'error', title: 'Transition Blocked', message: res.error ?? 'Check workflow rules.' });
      return;
    }
    showToast({
      type: 'success',
      title: 'Status Updated',
      message: `${task.code} moved to ${nextStatus.replace('_', ' ')}.`,
    });
  };

  return (
    <ScreenContainer>
      <View style={{ backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 14 }}>
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={10}
            style={[styles.backBtn, { backgroundColor: colors.primarySoft, borderRadius: 14 }]}>
            <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
              {task.code} • {project?.name ?? 'Project'}
            </Text>
            <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text, marginTop: 6 }]}>
              {task.title}
            </Text>
          </View>
        </View>

        <View style={[styles.badgeStrip, { flexWrap: 'wrap', marginBottom: 0 }]}>
          <StatusBadge status={task.status} />
          <PriorityBadge priority={task.priority} />
          {task.requiresReview ? <Badge label="Review Gate" tone="purple" /> : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: SPACING.md }}>
        <PrimaryButton
          title="Impact & Trace"
          variant="secondary"
          onPress={() => router.push(`/intelligence/task-insights?taskId=${task.id}` as never)}
          style={{ flex: 1 }}
        />
        {actor.role !== 'member' ? (
          <PrimaryButton
            title="What-If Assign"
            variant="secondary"
            onPress={() => router.push(`/intelligence/simulator?taskId=${task.id}` as never)}
            style={{ flex: 1 }}
          />
        ) : null}
      </View>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'tree', label: 'Tree & Deps' },
          { value: 'work', label: 'Work & Chat' },
          { value: 'history', label: 'History' },
        ]}
      />

      {/* OVERVIEW TAB */}
      {tab === 'overview' ? (
        <View style={{ marginTop: SPACING.xl, gap: SPACING.lg }}>
          <Card>
            <Text style={[TYPOGRAPHY.body, { color: colors.text }]}>{task.description}</Text>

            {task.status === 'blocked' && task.blockerReason ? (
              <View style={[styles.alertBox, { backgroundColor: colors.errorSoft }]}>
                <AlertTriangle size={16} color={colors.error} />
                <Text style={[TYPOGRAPHY.caption, { color: colors.error, flex: 1 }]}>
                  Blocker: {task.blockerReason}
                </Text>
              </View>
            ) : null}

            <View style={{ marginTop: SPACING.lg, gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>Progress</Text>
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text, fontVariant: ['tabular-nums'] }]}>
                  {task.progress}%
                </Text>
              </View>
              <ProgressBar value={task.progress} color={task.status === 'completed' ? colors.success : colors.primary} />
            </View>
          </Card>

          {/* Primary Workflow Actions */}
          <Card>
            <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginBottom: SPACING.md }]}>Actions</Text>
            <View style={styles.actionsGrid}>
              {editable && (task.status === 'todo' || task.status === 'blocked' || task.status === 'rework_required') ? (
                <PrimaryButton title="Start Progress" onPress={() => handleTransition('in_progress')} style={{ flex: 1 }} />
              ) : null}

              {editable && task.status === 'draft' ? (
                <PrimaryButton title="Move to To Do" onPress={() => handleTransition('todo')} style={{ flex: 1 }} />
              ) : null}

              {editable && task.status === 'in_progress' ? (
                <>
                  {task.requiresReview ? (
                    <PrimaryButton
                      title="Submit for Review"
                      icon={<Send size={15} color={colors.white} />}
                      onPress={() => handleTransition('in_review')}
                      style={{ flex: 1 }}
                    />
                  ) : (
                    <PrimaryButton
                      title="Mark Completed"
                      icon={<CheckCircle2 size={15} color={colors.white} />}
                      onPress={() => handleTransition('completed')}
                      style={{ flex: 1 }}
                    />
                  )}
                  <PrimaryButton
                    title="Flag Blocker"
                    variant="secondary"
                    onPress={() => {
                      setReasonText('');
                      setReasonModal({
                        nextStatus: 'blocked',
                        title: 'Report Task Blocker',
                        placeholder: 'Describe what is blocking progress...',
                      });
                    }}
                    style={{ flex: 1 }}
                  />
                </>
              ) : null}

              {task.status === 'in_review' && reviewable ? (
                <>
                  <PrimaryButton
                    title="Approve"
                    icon={<CheckCircle2 size={15} color={colors.white} />}
                    onPress={() => handleTransition('completed', 'Approved against acceptance criteria.')}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Request Rework"
                    variant="danger"
                    icon={<RotateCcw size={15} color={colors.white} />}
                    onPress={() => {
                      setReasonText('');
                      setReasonModal({
                        nextStatus: 'rework_required',
                        title: 'Request Rework',
                        placeholder: 'Provide required review feedback...',
                      });
                    }}
                    style={{ flex: 1 }}
                  />
                </>
              ) : null}

              {editable && (task.status === 'completed' || task.status === 'cancelled') ? (
                <PrimaryButton
                  title="Reopen Task"
                  variant="secondary"
                  icon={<RotateCcw size={15} color={colors.primary} />}
                  onPress={() => {
                    setReasonText('');
                    setReasonModal({
                      nextStatus: task.status === 'completed' ? 'in_progress' : 'todo',
                      title: 'Reopen Task',
                      placeholder: 'Enter reason for reopening...',
                    });
                  }}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>

            {editable && draft && (
              <View style={{ backgroundColor: colors.warningSoft, padding: SPACING.md, borderRadius: 12, gap: 8 }}>
                <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text }]}>A queued edit could not sync. Review your draft against the latest task before saving.</Text>
                <PrimaryButton title="Review draft" onPress={() => {
                  setEditVersion(task.version);
                  setEditTitle(draft.title ?? task.title);
                  setEditDesc(draft.description ?? task.description);
                  setEditDue(draft.dueDate ?? task.dueDate);
                  setEditEst(draft.estimatedMinutes == null ? String(task.estimatedHours ?? '') : String(draft.estimatedMinutes / 60));
                  setEditError('');
                  setEditModalVisible(true);
                }} />
                <PrimaryButton title="Discard draft" variant="secondary" onPress={() => void discardEdit(task.id)} />
              </View>
            )}
            {editable ? (
              <View style={[styles.actionsGrid, { marginTop: SPACING.sm }]}>
                <PrimaryButton
                  title="Edit Details"
                  variant="secondary"
                  icon={<Edit3 size={15} color={colors.primary} />}
                  onPress={() => {
                    setEditVersion(task.version);
                    setEditTitle(task.title);
                    setEditDesc(task.description);
                    setEditDue(task.dueDate);
                    setEditEst(task.estimatedHours !== null ? String(task.estimatedHours) : '');
                    setEditError('');
                    setEditModalVisible(true);
                  }}
                  style={{ flex: 1 }}
                />
                {actor.role !== 'member' ? (
                  <>
                    <PrimaryButton
                      title="Reassign"
                      variant="secondary"
                      icon={<UserPlus size={15} color={colors.primary} />}
                      onPress={() => setReassignSheetVisible(true)}
                      style={{ flex: 1 }}
                    />
                    <PrimaryButton
                      title="Archive"
                      variant="secondary"
                      icon={<Archive size={15} color={colors.textSecondary} />}
                      onPress={() => {
                        archiveTask(task.id);
                        router.back();
                      }}
                      style={{ flex: 1 }}
                    />
                  </>
                ) : null}
              </View>
            ) : null}
          </Card>

          {/* Checklist */}
          {task.checklist.length > 0 ? (
            <Card>
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginBottom: SPACING.md }]}>Checklist</Text>
              <View style={{ gap: SPACING.sm }}>
                {task.checklist.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      const res = toggleChecklistItem(task.id, item.id);
                      if (!res.ok) showToast({ type: 'error', title: 'Read-Only', message: res.error ?? 'Cannot modify checklist.' });
                    }}
                    style={styles.checkRow}>
                    <CheckSquare size={18} color={item.completed ? colors.success : colors.textMuted} />
                    <Text
                      style={[
                        TYPOGRAPHY.body,
                        {
                          color: item.completed ? colors.textSecondary : colors.text,
                          textDecorationLine: item.completed ? 'line-through' : 'none',
                          flex: 1,
                        },
                      ]}>
                      {item.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          ) : null}

          {/* Attachments */}
          <Card>
            <View style={[styles.personRow, { marginBottom: SPACING.sm }]}>
              <Paperclip size={16} color={colors.primary} />
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                Attachments ({task.attachments.length})
              </Text>
            </View>
            {task.attachments.length === 0 ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>No attachments added.</Text>
            ) : (
              task.attachments.map((att) => (
                <View key={att.id} style={[styles.logItem, styles.rowBetween, { borderTopColor: colors.borderSubtle }]}>
                  <Pressable
                    onPress={() => {
                      if (att.type === 'image') {
                        void openAttachmentViewer(att);
                      }
                    }}
                    style={{ flex: 1 }}>
                    <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]} numberOfLines={1}>
                      {att.name}
                    </Text>
                    {att.description ? (
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                        {att.description}
                      </Text>
                    ) : null}
                    <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginTop: 2 }]}>
                      {att.sizeLabel} • {att.type}
                    </Text>
                  </Pressable>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {att.type === 'image' ? (
                      <Pressable onPress={() => void openAttachmentViewer(att)} hitSlop={8}>
                        <Eye size={16} color={colors.primary} />
                      </Pressable>
                    ) : null}
                    {editable ? (
                      <Pressable
                        onPress={() => {
                          if (isBackendApiEnabled()) {
                            void deleteTaskAttachmentApi(att.id)
                              .then(() => hydrateFromBackend())
                              .then(() =>
                                showToast({ type: 'info', title: 'Attachment Removed', message: att.name }),
                              )
                              .catch((err) =>
                                showToast({
                                  type: 'error',
                                  title: 'Delete Failed',
                                  message: err instanceof Error ? err.message : 'Unable to delete attachment.',
                                }),
                              );
                            return;
                          }
                          const res = removeAttachment(task.id, att.id);
                          if (res.ok) showToast({ type: 'info', title: 'Attachment Removed', message: att.name });
                        }}
                        hitSlop={8}>
                        <Trash2 size={15} color={colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))
            )}
            {editable ? (
              <View style={[styles.logRow, { marginTop: SPACING.md }]}>
                <TextInput
                  value={attachmentName}
                  onChangeText={setAttachmentName}
                  placeholder="File name or screenshot description..."
                  placeholderTextColor={colors.textMuted}
                  style={[styles.noteInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
                />
                <PrimaryButton
                  title={uploadingShot ? '...' : 'Shot'}
                  variant="secondary"
                  icon={<ImagePlus size={14} color={colors.primary} />}
                  onPress={() => void handleAttachScreenshotFromDetail()}
                  disabled={uploadingShot}
                />
                {!isBackendApiEnabled() ? (
                  <PrimaryButton
                    title="Attach"
                    onPress={() => {
                      const res = addAttachment(task.id, { name: attachmentName, sizeLabel: '240 KB', type: 'document' });
                      if (!res.ok) {
                        showToast({ type: 'warning', title: 'Attachment', message: res.error ?? 'Enter file name' });
                      } else {
                        setAttachmentName('');
                        showToast({ type: 'success', title: 'Attached', message: 'Prototype attachment saved.' });
                      }
                    }}
                  />
                ) : null}
              </View>
            ) : null}
          </Card>

          {/* Collapsible Metadata */}
          <ExpandableSection
            title="People, Dates & Acceptance Criteria"
            subtitle={`${assignee?.name ?? 'Unassigned'} • Due ${task.dueDate}`}
            defaultExpanded={false}>
            <View style={{ gap: SPACING.md }}>
              <View style={styles.metaGrid}>
                <View style={styles.metaCell}>
                  <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>ASSIGNEE</Text>
                  <View style={styles.personRow}>
                    {assignee ? <Avatar name={assignee.name} color={assignee.avatarColor} size={22} /> : null}
                    <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]} numberOfLines={1}>
                      {assignee?.name}
                    </Text>
                  </View>
                </View>
                <View style={styles.metaCell}>
                  <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>OWNER & TEAM</Text>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]} numberOfLines={1}>
                    {owner?.name} {team ? `(${team.code})` : ''}
                  </Text>
                </View>
                <View style={styles.metaCell}>
                  <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>DEADLINE</Text>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
                    {task.dueDate}
                    {task.originalDueDate !== task.dueDate ? ` (orig ${task.originalDueDate})` : ''}
                  </Text>
                </View>
                <View style={styles.metaCell}>
                  <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>EFFORT</Text>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
                    {task.actualHours}h / {task.estimatedHours !== null ? `${task.estimatedHours}h` : 'Unestimated'}
                  </Text>
                </View>
              </View>

              {task.acceptanceCriteria.length > 0 ? (
                <View style={{ gap: 4 }}>
                  <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>ACCEPTANCE CRITERIA</Text>
                  {task.acceptanceCriteria.map((ac, idx) => (
                    <Text key={idx} style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                      • {ac}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          </ExpandableSection>
        </View>
      ) : null}

      {/* TREE & DEPENDENCIES TAB */}
      {tab === 'tree' ? (
        <View style={{ marginTop: SPACING.xl, gap: SPACING.lg }}>
          <Card>
            <View style={styles.rowBetween}>
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Deadline Risk</Text>
              <Badge
                label={risk.level.replace('_', ' ').toUpperCase()}
                tone={
                  risk.level === 'critical'
                    ? 'error'
                    : risk.level === 'high'
                      ? 'warning'
                      : risk.level === 'insufficient_info'
                        ? 'neutral'
                        : 'success'
                }
              />
            </View>
            <View style={{ marginTop: SPACING.sm, gap: 4 }}>
              {risk.reasons.map((r, i) => (
                <Text key={i} style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>• {r}</Text>
              ))}
              {risk.suggestedActions.map((a, i) => (
                <Text key={`act-${i}`} style={[TYPOGRAPHY.captionMedium, { color: colors.primary, marginTop: 2 }]}>
                  → {a}
                </Text>
              ))}
            </View>
          </Card>

          <Card noPadding>
            <View style={styles.cardHeaderPad}>
              <View style={styles.personRow}>
                <GitBranch size={16} color={colors.primary} />
                <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Delegation Tree</Text>
              </View>
              {editable ? (
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/task/create', params: { parentTaskId: task.id } } as never)
                  }
                  style={[styles.smallBtn, { backgroundColor: colors.primarySoft }]}>
                  <Plus size={13} color={colors.primary} />
                  <Text style={[TYPOGRAPHY.micro, { color: colors.primary }]}>
                    {actor.role === 'member' ? 'Add Subtask' : 'Delegate'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {parentTask ? (
              <ListRow
                title={`Parent: ${parentTask.code} ${parentTask.title}`}
                subtitle="Tap to view parent initiative"
                onPress={() => router.push(`/task/${parentTask.id}` as never)}
                showChevron
                showDivider={subtasks.length > 0}
              />
            ) : null}

            {subtasks.length === 0 ? (
              <View style={{ padding: SPACING.lg }}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>No subtasks delegated yet.</Text>
              </View>
            ) : (
              subtasks.map((sub, idx) => (
                <ListRow
                  key={sub.id}
                  title={`${sub.code}: ${sub.title}`}
                  right={<StatusBadge status={sub.status} />}
                  onPress={() => router.push(`/task/${sub.id}` as never)}
                  showDivider={idx < subtasks.length - 1}
                />
              ))
            )}
          </Card>

          <Card noPadding>
            <View style={styles.cardHeaderPad}>
              <View style={styles.personRow}>
                <Link2 size={16} color={colors.primary} />
                <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Dependencies</Text>
              </View>
            </View>
            {task.dependencyIds.length === 0 ? (
              <View style={{ padding: SPACING.lg }}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>No upstream dependencies.</Text>
              </View>
            ) : (
              task.dependencyIds.map((depId, idx) => {
                const depTask = tasks.find((t) => t.id === depId);
                if (!depTask) return null;
                const info = getDependencyDisplayInfo(actor, depTask, employees, teams);
                return (
                  <ListRow
                    key={depId}
                    title={`${info.code}: ${info.title}`}
                    subtitle={!info.visible ? 'Cross-team details masked by RBAC' : info.assigneeName}
                    right={<StatusBadge status={info.status} />}
                    onPress={info.visible ? () => router.push(`/task/${depTask.id}` as never) : undefined}
                    showDivider={idx < task.dependencyIds.length - 1}
                  />
                );
              })
            )}

            {downstreamTasks.length > 0 ? (
              <View style={{ padding: SPACING.lg, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
                <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginBottom: 4 }]}>
                  DOWNSTREAM BLOCKED ({downstreamTasks.length})
                </Text>
                {downstreamTasks.map((dt) => {
                  const info = getDependencyDisplayInfo(actor, dt, employees, teams);
                  return (
                    <Text key={dt.id} style={[TYPOGRAPHY.caption, { color: colors.text, marginTop: 3 }]}>
                      • {info.code}: {info.title}
                    </Text>
                  );
                })}
              </View>
            ) : null}
          </Card>
        </View>
      ) : null}

      {/* WORK & CHAT TAB */}
      {tab === 'work' ? (
        <View style={{ marginTop: SPACING.xl, gap: SPACING.lg }}>
          <Card>
            <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginBottom: SPACING.md }]}>Work Timer & Logs</Text>
            {activeTimer?.taskId === task.id ? (
              <PrimaryButton
                title="Stop & Log Timer"
                variant="danger"
                icon={<Square size={14} color={colors.white} />}
                onPress={() => {
                  stopAndLogTimer();
                  showToast({ type: 'success', title: 'Work Logged', message: 'Timer session added to work logs.' });
                }}
              />
            ) : (
              <PrimaryButton
                title="Start Work Timer"
                icon={<Play size={15} color={colors.white} />}
                onPress={() => startTimer(task.id)}
              />
            )}

            <View style={[styles.logRow, { marginTop: SPACING.md }]}>
              <TextInput
                value={logHours}
                onChangeText={setLogHours}
                keyboardType="numeric"
                placeholder="Hrs"
                placeholderTextColor={colors.textMuted}
                style={[styles.hoursInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
              <TextInput
                value={logNote}
                onChangeText={setLogNote}
                placeholder="Work log note..."
                placeholderTextColor={colors.textMuted}
                style={[styles.noteInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
              <PrimaryButton
                title="Log"
                onPress={() => {
                  const res = addWorkLog(task.id, Number(logHours), logNote);
                  if (!res.ok) {
                    showToast({ type: 'error', title: 'Invalid Work Log', message: res.error ?? 'Invalid hours' });
                  } else {
                    setLogNote('');
                    showToast({ type: 'success', title: 'Hours Logged', message: `Added ${logHours}h to ${task.code}.` });
                  }
                }}
              />
            </View>

            {task.workLogs.map((wl) => {
              const emp = employees.find((e) => e.id === wl.employeeId);
              return (
                <View key={wl.id} style={[styles.logItem, { borderTopColor: colors.borderSubtle }]}>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
                    {emp?.name} • {wl.hours}h
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]}>{wl.note}</Text>
                </View>
              );
            })}
          </Card>

          <Card>
            <View style={[styles.personRow, { marginBottom: SPACING.md }]}>
              <MessageSquare size={16} color={colors.primary} />
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Comments ({task.comments.length})</Text>
            </View>
            {task.comments.map((c) => {
              const author = employees.find((e) => e.id === c.authorId);
              return (
                <View key={c.id} style={[styles.commentBubble, { backgroundColor: colors.elevatedSurface }]}>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>{author?.name}</Text>
                  <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary, marginTop: 3 }]}>{c.body}</Text>
                </View>
              );
            })}
            <View style={[styles.logRow, { marginTop: SPACING.md }]}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Write a comment..."
                placeholderTextColor={colors.textMuted}
                style={[styles.noteInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
              <PrimaryButton
                title="Post"
                onPress={() => {
                  const res = addTaskComment(task.id, commentText);
                  if (res.ok) setCommentText('');
                }}
              />
            </View>
          </Card>
        </View>
      ) : null}

      {/* HISTORY TAB (Vertical Timeline) */}
      {tab === 'history' ? (
        <View style={{ marginTop: SPACING.xl, gap: SPACING.lg }}>
          {task.reviewHistory.length > 0 ? (
            <Card>
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginBottom: SPACING.sm }]}>Review Decisions</Text>
              {task.reviewHistory.map((rev) => {
                const reviewer = employees.find((e) => e.id === rev.reviewerId);
                return (
                  <View key={rev.id} style={[styles.logItem, { borderTopColor: colors.borderSubtle }]}>
                    <View style={styles.rowBetween}>
                      <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>{reviewer?.name}</Text>
                      <Badge
                        label={rev.decision === 'approved' ? 'Approved' : 'Rework'}
                        tone={rev.decision === 'approved' ? 'success' : 'warning'}
                      />
                    </View>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>{rev.feedback}</Text>
                  </View>
                );
              })}
            </Card>
          ) : null}

          <Card>
            <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, marginBottom: 4 }]}>Activity Timeline</Text>
            <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginBottom: SPACING.md }]}>
              Created by {creator?.name ?? 'System'}
            </Text>
            {task.activityHistory.map((act, idx) => {
              const actorEmp = employees.find((e) => e.id === act.actorId);
              return (
                <View key={act.id} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    <View style={[styles.timelineDot, { backgroundColor: colors.primary }]} />
                    {idx < task.activityHistory.length - 1 ? (
                      <View style={[styles.timelineLine, { backgroundColor: colors.border }]} />
                    ) : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: SPACING.md }}>
                    <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
                      {actorEmp?.name}: {act.action}
                    </Text>
                    {act.detail ? (
                      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]}>{act.detail}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Card>
        </View>
      ) : null}

      {/* Reason / Feedback Modal */}
      <Modal visible={Boolean(reasonModal)} transparent animationType="fade" onRequestClose={() => setReasonModal(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginBottom: SPACING.sm }]}>
              {reasonModal?.title}
            </Text>
            <TextInput
              value={reasonText}
              onChangeText={setReasonText}
              placeholder={reasonModal?.placeholder}
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.modalTextarea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <View style={styles.actionsGrid}>
              <PrimaryButton title="Cancel" variant="secondary" onPress={() => setReasonModal(null)} style={{ flex: 1 }} />
              <PrimaryButton
                title="Confirm"
                onPress={() => {
                  if (!reasonModal) return;
                  const res = transitionTaskStatus(task.id, reasonModal.nextStatus, {
                    reason: reasonText,
                    feedback: reasonText,
                  });
                  if (!res.ok) {
                    showToast({ type: 'error', title: 'Validation Error', message: res.error ?? 'Reason is required.' });
                    return;
                  }
                  setReasonModal(null);
                  showToast({ type: 'success', title: 'Status Updated', message: `${task.code} updated successfully.` });
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>

      {/* Reassign Bottom Sheet */}
      <BottomSheetModal
        visible={reassignSheetVisible}
        title="Reassign Task"
        onClose={() => setReassignSheetVisible(false)}>
        <TextInput
          value={reassignSearch}
          onChangeText={setReassignSearch}
          placeholder="Search authorized employees..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.noteInput,
            { flex: 0, marginBottom: SPACING.md, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface },
          ]}
        />
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 340 }}>
          {authorizedAssignees
            .filter((emp) => {
              const q = reassignSearch.trim().toLowerCase();
              return !q || emp.name.toLowerCase().includes(q) || emp.title.toLowerCase().includes(q);
            })
            .map((emp, idx, arr) => {
              const isCurrent = emp.id === task.assigneeId;
              return (
                <ListRow
                  key={emp.id}
                  left={<Avatar name={emp.name} color={emp.avatarColor} size={30} />}
                  title={emp.name}
                  subtitle={emp.title}
                  right={isCurrent ? <Badge label="Current" tone="primary" /> : undefined}
                  onPress={
                    isCurrent
                      ? undefined
                      : () => {
                          const res = reassignTask(task.id, emp.id);
                          if (!res.ok) {
                            showToast({ type: 'error', title: 'Cannot Reassign', message: res.error ?? 'Unauthorized' });
                          } else {
                            setReassignSheetVisible(false);
                            setReassignSearch('');
                            showToast({ type: 'success', title: 'Task Reassigned', message: `${task.code} assigned to ${emp.name}.` });
                          }
                        }
                  }
                  showDivider={idx < arr.length - 1}
                />
              );
            })}
        </ScrollView>
      </BottomSheetModal>

      {/* Edit Task Modal */}
      <Modal visible={editModalVisible} transparent animationType="fade" onRequestClose={() => {
        if (!savingEdit) setEditModalVisible(false);
      }}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginBottom: SPACING.md }]}>
              Edit {task.code}
            </Text>
            <TextInput
              editable={!savingEdit}
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="Task title"
              placeholderTextColor={colors.textMuted}
              style={[styles.noteInput, { flex: 0, marginBottom: SPACING.sm, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              editable={!savingEdit}
              value={editDesc}
              onChangeText={setEditDesc}
              placeholder="Description"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.modalTextarea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <View style={{ flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md }}>
              <TextInput
                editable={!savingEdit}
                value={editDue}
                onChangeText={setEditDue}
                placeholder="Due YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                style={[styles.noteInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
              <TextInput
                editable={!savingEdit}
                value={editEst}
                onChangeText={setEditEst}
                keyboardType="numeric"
                placeholder="Est (h)"
                placeholderTextColor={colors.textMuted}
                style={[styles.hoursInput, { width: 84, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
            </View>
            {editError ? (
              <Text accessibilityRole="alert" style={{ color: colors.error, marginBottom: SPACING.sm }}>{editError}</Text>
            ) : null}
            <View style={styles.actionsGrid}>
              <PrimaryButton title="Cancel" variant="secondary" disabled={savingEdit} onPress={() => setEditModalVisible(false)} style={{ flex: 1 }} />
              <PrimaryButton
                title="Save"
                loading={savingEdit}
                onPress={async () => {
                  if (savingEdit) return;
                  setSavingEdit(true);
                  setEditError('');
                  const est = editEst.trim() ? Number(editEst) : null;
                  const res = await updateTask(task.id, {
                    title: editTitle,
                    description: editDesc,
                    dueDate: editDue,
                    estimatedHours: est,
                  }, editVersion).finally(() => setSavingEdit(false));
                  if (!res.ok) {
                    setEditError(res.error ?? 'Could not update the task.');
                    return;
                  }
                  setEditModalVisible(false);
                  showToast({ type: res.warning ? 'warning' : 'success', title: res.warning ? 'Check sync status' : 'Task Updated', message: res.warning ?? `${task.code} changes saved.` });
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
      {/* Full-Screen Screenshot Viewer Modal with Zoom */}
      <Modal
        visible={Boolean(viewerAttachment)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerAttachment(null)}>
        <View style={[styles.viewerBackdrop, { backgroundColor: 'rgba(9, 15, 28, 0.96)' }]}>
          <View style={styles.viewerTopBar}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[TYPOGRAPHY.cardHeading, { color: '#FFFFFF' }]}>
                {viewerAttachment?.name}
              </Text>
              {viewerAttachment?.description ? (
                <Text style={[TYPOGRAPHY.caption, { color: '#CBD5E1', marginTop: 2 }]}>
                  {viewerAttachment.description}
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable onPress={() => setZoomScale((z) => Math.max(1, Number((z - 0.5).toFixed(1))))} hitSlop={8}>
                <ZoomOut size={20} color="#FFFFFF" />
              </Pressable>
              <Text style={[TYPOGRAPHY.captionMedium, { color: '#FFFFFF' }]}>{zoomScale}x</Text>
              <Pressable onPress={() => setZoomScale((z) => Math.min(3, Number((z + 0.5).toFixed(1))))} hitSlop={8}>
                <ZoomIn size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => setViewerAttachment(null)} hitSlop={10}>
                <X size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.viewerScrollContent}
            maximumZoomScale={3}
            minimumZoomScale={1}
            horizontal={zoomScale > 1}>
            {viewerLoading ? (
              <ActivityIndicator size="large" color="#FFFFFF" />
            ) : viewerError ? (
              <Text style={[TYPOGRAPHY.body, { color: '#F87171', textAlign: 'center', padding: 24 }]}>
                {viewerError}
              </Text>
            ) : viewerUri ? (
              <Image
                source={{ uri: viewerUri }}
                resizeMode="contain"
                style={{
                  width: 340 * zoomScale,
                  height: 460 * zoomScale,
                }}
              />
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm, marginBottom: SPACING.md },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: SPACING.lg },
  badgeStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: SPACING.lg },
  alertBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: SPACING.md, borderRadius: RADII.sm, marginTop: SPACING.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
  metaCell: { width: '46%', gap: 3 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  actionsGrid: { flexDirection: 'row', gap: SPACING.sm, flexWrap: 'wrap' },
  cardHeaderPad: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACING.lg, paddingBottom: SPACING.sm },
  smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADII.full },
  logRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  hoursInput: { width: 58, borderWidth: 1, borderRadius: RADII.sm, paddingHorizontal: 8, paddingVertical: 9, fontSize: 14 },
  noteInput: { flex: 1, borderWidth: 1, borderRadius: RADII.sm, paddingHorizontal: 10, paddingVertical: 9, fontSize: 14 },
  logItem: { borderTopWidth: 1, paddingTop: SPACING.sm, marginTop: SPACING.sm },
  commentBubble: { padding: SPACING.md, borderRadius: RADII.md, marginBottom: SPACING.sm },
  timelineRow: { flexDirection: 'row', gap: SPACING.md },
  timelineRail: { alignItems: 'center', width: 14, paddingTop: 4 },
  timelineDot: { width: 8, height: 8, borderRadius: 4 },
  timelineLine: { width: 2, flex: 1, marginTop: 4 },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: SPACING.screen },
  modalCard: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  modalTextarea: { borderWidth: 1, borderRadius: RADII.sm, padding: 10, minHeight: 80, textAlignVertical: 'top', marginBottom: SPACING.md },
  viewerBackdrop: { flex: 1, paddingTop: 48, paddingBottom: 24 },
  viewerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.screen,
    paddingBottom: SPACING.md,
    gap: 12,
  },
  viewerScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
});
