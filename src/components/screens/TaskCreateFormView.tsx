import React, { useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Flag,
  FolderKanban,
  ImagePlus,
  Layers,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react-native';
import { addDays, format } from 'date-fns';
import {
  Avatar,
  Badge,
  BottomSheetModal,
  Card,
  ExpandableSection,
  ListRow,
  PrimaryButton,
  ProgressBar,
  ScreenContainer,
} from '@/components/ui/Primitives';
import { TaskPropertyRow } from '@/components/ui/V3Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { apiRequest, isBackendApiEnabled } from '@/services/api/apiClient';
import { createProjectApi } from '@/services/api/adminApi';
import { uploadTaskAttachmentApi } from '@/services/api/attachmentApi';
import { getAuthorizedAssignees, getVisibleTasks } from '@/permissions/rbac';
import { recommendEmployeesForTask, simulateTaskAssignment } from '@/features/workload/workloadEngine';
import { CATEGORY_LABELS, PRIORITY_LABELS } from '@/constants/labels';
import { formatHumanDate } from '@/utils/formatters';
import { TaskCategory, TaskPriority, TaskVisibility } from '@/types/domain';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters'),
  description: z.string().trim().min(2, 'Description must be at least 2 characters'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  estimatedHours: z.string().optional(),
  tagsText: z.string().optional(),
  checklistText: z.string().optional(),
});

type FormValues = z.infer<typeof createTaskSchema>;

export function TaskCreateFormView({
  initialParentTaskId,
  initialDueDate,
  isTabScreen = false,
}: {
  initialParentTaskId?: string;
  initialDueDate?: string;
  isTabScreen?: boolean;
}) {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const insets = useSafeAreaInsets();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const createTask = useAppStore((s) => s.createTask);
  const hydrateFromBackend = useAppStore((s) => s.hydrateFromBackend);

  const actor = employees.find((e) => e.id === activeUserId);
  const authorizedAssignees = useMemo(
    () => (actor ? getAuthorizedAssignees(actor, employees, teams) : []),
    [actor, employees, teams],
  );
  const visibleTasks = useMemo(
    () => (actor ? getVisibleTasks(actor, tasks, employees, teams).filter((t) => !t.isArchived) : []),
    [actor, tasks, employees, teams],
  );

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const defaultDue = initialDueDate || format(addDays(new Date(), 5), 'yyyy-MM-dd');

  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [newProjCode, setNewProjCode] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [creatingProj, setCreatingProj] = useState(false);
  const [category, setCategory] = useState<TaskCategory>(
    initialParentTaskId ? 'subtask' : actor?.role === 'member' ? 'individual' : 'assigned',
  );
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [dueDate, setDueDate] = useState(defaultDue);
  const [assigneeId, setAssigneeId] = useState(actor?.id ?? authorizedAssignees[0]?.id ?? '');
  const [parentTaskId, setParentTaskId] = useState<string | null>(initialParentTaskId ?? null);
  const [requiresReview, setRequiresReview] = useState(actor?.role !== 'cto');
  const [visibility, setVisibility] = useState<TaskVisibility>(actor?.role === 'member' ? 'team' : 'department');
  const [isRecurring, setIsRecurring] = useState(false);
  const [selectedDepIds, setSelectedDepIds] = useState<string[]>([]);
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdTaskId, setCreatedTaskId] = useState<string | null>(null);
  const [uploadFailedMsg, setUploadFailedMsg] = useState<string | null>(null);
  const [taskIdemKey] = useState(() => `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const [attIdemKey] = useState(() => `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

  const [projectSheetVisible, setProjectSheetVisible] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [assigneeSheetVisible, setAssigneeSheetVisible] = useState(false);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [prioritySheetVisible, setPrioritySheetVisible] = useState(false);
  const [categorySheetVisible, setCategorySheetVisible] = useState(false);
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [screenshot, setScreenshot] = useState<{
    uri: string;
    fileName: string;
    sizeLabel: string;
    contentType: string;
    base64?: string;
  } | null>(null);
  const [screenshotNote, setScreenshotNote] = useState('');

  const handlePickScreenshot = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast({
        type: 'warning',
        title: 'Permission Needed',
        message: 'Allow photo library access to attach an optional screenshot.',
      });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.7,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const fileName = asset.fileName ?? `screenshot_${Date.now()}.jpg`;
    const mime = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const sizeKb = asset.fileSize ? Math.max(1, Math.round(asset.fileSize / 1024)) : 120;
    setScreenshot({
      uri: asset.uri,
      fileName,
      sizeLabel: `${sizeKb} KB`,
      contentType: mime,
      base64: asset.base64 ?? undefined,
    });
  };

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(createTaskSchema),
    mode: 'onChange',
    defaultValues: {
      title: '',
      description: '',
      startDate: todayStr,
      estimatedHours: '8',
      tagsText: '',
      checklistText: '',
    },
  });

  const watchedTags = useWatch({ control, name: 'tagsText' }) ?? '';
  const watchedEst = useWatch({ control, name: 'estimatedHours' });
  const parsedEstHours = watchedEst && !Number.isNaN(Number(watchedEst)) ? Number(watchedEst) : null;

  const availableProjects = useMemo(() => {
    if (!actor || actor.role !== 'member') return projects;
    const assigned = projects.filter(
      (p) =>
        (p.memberIds ?? []).includes(actor.id) ||
        (actor.teamId ? p.teamIds.includes(actor.teamId) : false) ||
        tasks.some((t) => t.projectId === p.id && (t.assigneeId === actor.id || t.ownerId === actor.id)),
    );
    return assigned.length > 0 ? assigned : projects;
  }, [actor, projects, tasks]);

  const effectiveProjectId = projectId || availableProjects[0]?.id || '';
  const selectedProject = availableProjects.find((p) => p.id === effectiveProjectId) ?? projects.find((p) => p.id === effectiveProjectId);
  const selectedAssignee = employees.find((e) => e.id === assigneeId);
  const isManagementRole = actor?.role !== 'member';

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return availableProjects;
    return availableProjects.filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));
  }, [availableProjects, projectSearch]);

  const filteredAssignees = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    if (!q) return authorizedAssignees;
    return authorizedAssignees.filter(
      (e) => e.name.toLowerCase().includes(q) || e.title.toLowerCase().includes(q),
    );
  }, [authorizedAssignees, assigneeSearch]);

  const simulation = useMemo(() => {
    if (!selectedAssignee || !isManagementRole) return null;
    return simulateTaskAssignment(selectedAssignee, parsedEstHours, tasks);
  }, [selectedAssignee, parsedEstHours, tasks, isManagementRole]);

  const recommendations = useMemo(() => {
    if (!showRecommendations || !isManagementRole) return [];
    const reqSkills = watchedTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return recommendEmployeesForTask(
      { requiredSkills: reqSkills, estimatedHours: parsedEstHours, dueDate },
      authorizedAssignees,
      tasks,
    ).slice(0, 4);
  }, [showRecommendations, isManagementRole, watchedTags, parsedEstHours, dueDate, authorizedAssignees, tasks]);

  if (!actor) return null;

  const uploadScreenshotForTask = async (taskId: string) => {
    if (!screenshot?.base64) return true;
    try {
      await uploadTaskAttachmentApi(
        {
          taskId,
          fileName: screenshot.fileName,
          contentType: screenshot.contentType,
          contentBase64: screenshot.base64,
          attachmentType: 'image',
          description: screenshotNote.trim() || undefined,
        },
        attIdemKey,
      );
      return true;
    } catch (err) {
      setUploadFailedMsg(
        err instanceof Error
          ? `Task was created, but screenshot upload failed: ${err.message}`
          : 'Task was created, but screenshot upload failed. You can retry upload.',
      );
      return false;
    }
  };

  const handleRetryUpload = async () => {
    if (!createdTaskId || submitting) return;
    setSubmitting(true);
    setUploadFailedMsg(null);
    const ok = await uploadScreenshotForTask(createdTaskId);
    await hydrateFromBackend();
    setSubmitting(false);
    if (ok) {
      showToast({ type: 'success', title: 'Screenshot Uploaded', message: 'Attachment saved to task.' });
      if (isTabScreen) {
        router.replace('/(member)/my-tasks' as never);
      } else {
        router.back();
      }
    }
  };

  const onSubmit = async (data: FormValues) => {
    if (submitting) return;
    setSubmitting(true);
    setUploadFailedMsg(null);

    const estNum = data.estimatedHours?.trim() ? Number(data.estimatedHours) : null;
    if (estNum !== null && (Number.isNaN(estNum) || estNum <= 0)) {
      setSubmitting(false);
      showToast({ type: 'warning', title: 'Invalid Estimate', message: 'Estimated hours must be positive or left blank.' });
      return;
    }

    if (isBackendApiEnabled()) {
      if (!effectiveProjectId) {
        setSubmitting(false);
        showToast({
          type: 'warning',
          title: 'Project Required',
          message: 'No project exists yet. Create a project first before creating tasks.',
        });
        return;
      }
      let targetTaskId = createdTaskId;
      try {
        if (!targetTaskId) {
          const created = await apiRequest<{ id: string; task_code: string; title: string }>('/tasks', {
            method: 'POST',
            idempotencyKey: taskIdemKey,
            body: {
              title: data.title.trim(),
              description: data.description.trim(),
              projectId: effectiveProjectId,
              category: parentTaskId ? 'subtask' : category,
              teamId:
                selectedAssignee?.teamId ??
                teams.find((t) => t.leadId === assigneeId)?.id ??
                actor.teamId ??
                undefined,
              ownerId: assigneeId,
              assigneeId,
              parentTaskId: parentTaskId ?? undefined,
              priority,
              startDate: data.startDate,
              dueDate,
              estimatedMinutes: estNum !== null ? Math.round(estNum * 60) : undefined,
              checklistTitles: (data.checklistText ?? '').split('\n').filter(Boolean),
              tags: (data.tagsText ?? '').split(',').map((s) => s.trim()).filter(Boolean),
              dependencyIds: selectedDepIds,
              requiresReview,
              visibility,
              isRecurring,
              recurrenceRule: isRecurring ? 'weekly' : undefined,
            },
          });
          targetTaskId = created.id;
          setCreatedTaskId(created.id);
        }

        const uploadOk = await uploadScreenshotForTask(targetTaskId);
        await hydrateFromBackend();
        setSubmitting(false);
        if (!uploadOk) {
          showToast({
            type: 'warning',
            title: 'Task Saved — Screenshot Failed',
            message: 'Task created successfully. Retry screenshot upload below.',
          });
          return;
        }
        showToast({ type: 'success', title: 'Task Created', message: `"${data.title}" created.` });
        if (isTabScreen) {
          router.replace('/(member)/my-tasks' as never);
        } else {
          router.back();
        }
      } catch (err) {
        setSubmitting(false);
        showToast({
          type: 'error',
          title: 'Create Failed',
          message: err instanceof Error ? err.message : 'Unable to create task.',
        });
      }
      return;
    }

    const res = createTask({
      title: data.title,
      description: data.description,
      projectId,
      category: parentTaskId ? 'subtask' : category,
      owningTeamId: selectedAssignee?.teamId ?? actor.teamId ?? null,
      ownerId: assigneeId,
      assigneeId,
      parentTaskId,
      priority,
      startDate: data.startDate,
      dueDate,
      estimatedHours: estNum,
      checklistTitles: (data.checklistText ?? '').split('\n').filter(Boolean),
      tags: (data.tagsText ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      dependencyIds: selectedDepIds,
      requiresReview,
      visibility,
      isRecurring,
      recurrenceRule: isRecurring ? 'weekly' : undefined,
      initialAttachments: screenshot
        ? [
            {
              name: screenshot.fileName,
              sizeLabel: screenshot.sizeLabel,
              type: 'image',
              description: screenshotNote.trim() || undefined,
              previewUri: screenshot.uri,
              contentType: screenshot.contentType,
              contentBase64: screenshot.base64,
            },
          ]
        : undefined,
    });

    setSubmitting(false);

    if (!res.ok) {
      showToast({ type: 'error', title: 'Validation Error', message: res.error ?? 'Could not create task.' });
      return;
    }

    showToast({
      type: 'success',
      title: 'Task Created',
      message: res.data ? `${res.data.code} "${res.data.title}" created.` : `"${data.title}" created.`,
    });
    if (isTabScreen) {
      router.replace('/(member)/my-tasks' as never);
    } else {
      router.back();
    }
  };

  const quickDates = [
    { label: 'Today', value: format(new Date(), 'yyyy-MM-dd') },
    { label: 'Tomorrow', value: format(addDays(new Date(), 1), 'yyyy-MM-dd') },
    { label: 'In 3 Days', value: format(addDays(new Date(), 3), 'yyyy-MM-dd') },
    { label: 'Next Week', value: format(addDays(new Date(), 7), 'yyyy-MM-dd') },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenContainer contentStyle={{ paddingBottom: 100 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.headerRow}>
            {!isTabScreen ? (
              <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
                <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
                {initialParentTaskId ? 'Delegate Subtask' : 'New Task'}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                {isManagementRole
                  ? 'Assign work or create an individual deliverable'
                  : 'Create an individual or team-shared task'}
              </Text>
            </View>
          </View>

          {/* Clean Title & Description Composer */}
          <Card style={{ marginBottom: SPACING.lg }}>
            <Controller
              control={control}
              name="title"
              render={({ field: { value, onChange, onBlur } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder="Task title..."
                  placeholderTextColor={colors.textMuted}
                  style={[TYPOGRAPHY.sectionHeading, styles.titleInput, { color: colors.text }]}
                />
              )}
            />
            {errors.title ? <Text style={[TYPOGRAPHY.micro, { color: colors.error, marginBottom: 6 }]}>{errors.title.message}</Text> : null}

            <Controller
              control={control}
              name="description"
              render={({ field: { value, onChange, onBlur } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  multiline
                  placeholder="Add description, scope, or technical notes..."
                  placeholderTextColor={colors.textMuted}
                  style={[TYPOGRAPHY.body, styles.descInput, { color: colors.textSecondary }]}
                />
              )}
            />
            {errors.description ? (
              <Text style={[TYPOGRAPHY.micro, { color: colors.error, marginTop: 4 }]}>{errors.description.message}</Text>
            ) : null}
          </Card>

          {/* Optional Screenshot & Description for Extra Accuracy */}
          <Card style={{ marginBottom: SPACING.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                  Screenshot (Optional)
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                  Attach a reference image with an optional note for clarity
                </Text>
              </View>
              <Pressable
                onPress={() => void handlePickScreenshot()}
                style={[
                  styles.attachBtn,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                ]}>
                <ImagePlus size={16} color={colors.primary} />
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>
                  {screenshot ? 'Replace' : 'Add'}
                </Text>
              </Pressable>
            </View>

            {screenshot ? (
              <View style={{ marginTop: SPACING.md }}>
                <View style={[styles.previewRow, { backgroundColor: colors.elevatedSurface, borderColor: colors.border }]}>
                  <Image source={{ uri: screenshot.uri }} style={styles.previewThumb} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
                      {screenshot.fileName}
                    </Text>
                    <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>
                      {screenshot.sizeLabel}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setScreenshot(null);
                      setScreenshotNote('');
                    }}
                    hitSlop={10}>
                    <X size={18} color={colors.textSecondary} />
                  </Pressable>
                </View>

                <TextInput
                  value={screenshotNote}
                  onChangeText={setScreenshotNote}
                  placeholder="Optional screenshot description (e.g. error state or UI target)..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  style={[
                    styles.screenshotNoteInput,
                    { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface },
                  ]}
                />
              </View>
            ) : null}
            {uploadFailedMsg ? (
              <View style={{ marginTop: SPACING.md, padding: SPACING.md, borderRadius: RADII.md, backgroundColor: colors.errorSoft }}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.error, marginBottom: SPACING.sm }]}>
                  {uploadFailedMsg}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <PrimaryButton
                    title="Retry Upload"
                    onPress={() => void handleRetryUpload()}
                    loading={submitting}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Skip & Open"
                    variant="secondary"
                    onPress={() => {
                      if (isTabScreen) {
                        router.replace('/(member)/my-tasks' as never);
                      } else {
                        router.back();
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : null}
          </Card>

          {/* Linear-style Property Rows */}
          <Card noPadding style={{ marginBottom: SPACING.lg }}>
            <TaskPropertyRow
              icon={<FolderKanban size={ICON_SIZES.sm} color={colors.textMuted} />}
              label="Project"
              value={selectedProject?.name ?? 'Select'}
              onPress={() => setProjectSheetVisible(true)}
            />
            <TaskPropertyRow
              icon={<Flag size={ICON_SIZES.sm} color={colors.textMuted} />}
              label="Priority"
              value={PRIORITY_LABELS[priority]}
              onPress={() => setPrioritySheetVisible(true)}
            />
            <TaskPropertyRow
              icon={<Calendar size={ICON_SIZES.sm} color={colors.textMuted} />}
              label="Due Date"
              value={`${formatHumanDate(dueDate)} (${dueDate})`}
              onPress={() => setDateSheetVisible(true)}
            />
            <TaskPropertyRow
              icon={<Layers size={ICON_SIZES.sm} color={colors.textMuted} />}
              label="Task Type"
              value={CATEGORY_LABELS[category]}
              onPress={() => setCategorySheetVisible(true)}
              showDivider={isManagementRole}
            />
            {isManagementRole ? (
              <TaskPropertyRow
                icon={<User size={ICON_SIZES.sm} color={colors.textMuted} />}
                label="Assignee"
                value={selectedAssignee?.name ?? 'Select'}
                onPress={() => setAssigneeSheetVisible(true)}
                showDivider={false}
              />
            ) : null}
          </Card>

          {/* Authorized Management Intelligence: Smart Match & Capacity Simulation */}
          {isManagementRole && authorizedAssignees.length > 1 ? (
            <Card style={{ marginBottom: SPACING.lg }}>
              <View style={styles.rowBetween}>
                <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Capacity & Matching</Text>
                <Pressable
                  onPress={() => setShowRecommendations((v) => !v)}
                  style={[styles.recBtn, { backgroundColor: colors.primarySoft }]}>
                  <Sparkles size={13} color={colors.primary} />
                  <Text style={[TYPOGRAPHY.micro, { color: colors.primary }]}>
                    {showRecommendations ? 'Hide Match' : 'Smart Match'}
                  </Text>
                </Pressable>
              </View>

              {showRecommendations && recommendations.length > 0 ? (
                <View style={[styles.recPanel, { backgroundColor: colors.elevatedSurface, borderColor: colors.border }]}>
                  {recommendations.map((rec) => (
                    <Pressable
                      key={rec.employee.id}
                      onPress={() => setAssigneeId(rec.employee.id)}
                      style={[styles.recItem, { borderBottomColor: colors.borderSubtle }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text }]}>
                          {rec.employee.name} · {rec.matchScore}% Match
                        </Text>
                        <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary }]}>{rec.explanation}</Text>
                      </View>
                      {assigneeId === rec.employee.id ? <Check size={16} color={colors.success} /> : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {simulation ? (
                <View
                  style={[
                    styles.simBox,
                    { backgroundColor: simulation.wouldExceedCapacity ? colors.warningSoft : colors.elevatedSurface },
                  ]}>
                  <View style={styles.rowBetween}>
                    <Text style={[TYPOGRAPHY.captionMedium, { color: colors.text }]}>
                      Utilization: {simulation.currentUtilizationPct}% → {simulation.projectedUtilizationPct}%
                    </Text>
                    <Badge
                      label={simulation.wouldExceedCapacity ? 'Over Capacity' : 'Feasible'}
                      tone={simulation.wouldExceedCapacity ? 'warning' : 'success'}
                    />
                  </View>
                  <View style={{ marginTop: 6 }}>
                    <ProgressBar
                      value={simulation.projectedUtilizationPct}
                      color={simulation.wouldExceedCapacity ? colors.warning : colors.success}
                    />
                  </View>
                  {simulation.warningMessage ? (
                    <View style={styles.warnRow}>
                      <AlertTriangle size={13} color={colors.warning} />
                      <Text style={[TYPOGRAPHY.micro, { color: colors.warning, flex: 1 }]}>{simulation.warningMessage}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
          </Card>
          ) : null}

          {/* Progressive Disclosure: Optional Advanced Options */}
          <ExpandableSection title="Advanced Options" subtitle="Effort estimate, checklist, dependencies & visibility">
            <View style={{ gap: SPACING.md }}>
              <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>Start Date</Text>
                  <Controller
                    control={control}
                    name="startDate"
                    render={({ field: { value, onChange } }) => (
                      <TextInput
                        value={value}
                        onChangeText={onChange}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.textMuted}
                        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
                      />
                    )}
                  />
                </View>
                <View style={{ width: 110 }}>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>Est. Hours</Text>
                  <Controller
                    control={control}
                    name="estimatedHours"
                    render={({ field: { value, onChange } }) => (
                      <TextInput
                        value={value}
                        onChangeText={onChange}
                        keyboardType="numeric"
                        placeholder="8"
                        placeholderTextColor={colors.textMuted}
                        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
                      />
                    )}
                  />
                </View>
              </View>

              <View>
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>
                  Skill Tags (comma-separated)
                </Text>
                <Controller
                  control={control}
                  name="tagsText"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="e.g., NestJS, PostgreSQL"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
                    />
                  )}
                />
              </View>

              <View>
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>
                  Checklist Items (one per line)
                </Text>
                <Controller
                  control={control}
                  name="checklistText"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      multiline
                      placeholder={'Write unit tests\nUpdate docs'}
                      placeholderTextColor={colors.textMuted}
                      style={[styles.textarea, { minHeight: 68, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
                    />
                  )}
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={[TYPOGRAPHY.bodyMedium, { color: colors.text }]}>Requires Manager/Lead Review</Text>
                <Switch
                  value={requiresReview}
                  onValueChange={setRequiresReview}
                  trackColor={{ false: colors.border, true: colors.primary }}
                />
              </View>

              {isManagementRole ? (
                <View>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>
                    Upstream Dependencies ({selectedDepIds.length})
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {visibleTasks.slice(0, 10).map((t) => {
                      const active = selectedDepIds.includes(t.id);
                      return (
                        <Pressable
                          key={t.id}
                          onPress={() =>
                            setSelectedDepIds((prev) =>
                              prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                            )
                          }
                          style={[
                            styles.chip,
                            { backgroundColor: active ? colors.primarySoft : colors.elevatedSurface, borderColor: active ? colors.primary : colors.border },
                          ]}>
                          <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.primary : colors.text }]}>
                            {t.code}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {!initialParentTaskId && visibleTasks.some((t) => t.category === 'parent' || t.category === 'delegated' || t.assigneeId === actor.id) ? (
                <View>
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>
                    Parent Initiative
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    <Pressable
                      onPress={() => setParentTaskId(null)}
                      style={[
                        styles.chip,
                        { backgroundColor: parentTaskId === null ? colors.primary : colors.elevatedSurface, borderColor: colors.border },
                      ]}>
                      <Text style={[TYPOGRAPHY.captionMedium, { color: parentTaskId === null ? colors.white : colors.text }]}>
                        None
                      </Text>
                    </Pressable>
                    {visibleTasks
                      .filter((t) => t.category === 'parent' || t.category === 'delegated')
                      .slice(0, 8)
                      .map((t) => {
                        const active = parentTaskId === t.id;
                        return (
                          <Pressable
                            key={t.id}
                            onPress={() => setParentTaskId(t.id)}
                            style={[
                              styles.chip,
                              { backgroundColor: active ? colors.primary : colors.elevatedSurface, borderColor: colors.border },
                            ]}>
                            <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.text }]}>
                              {t.code}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </ScrollView>
                </View>
              ) : null}

              <View>
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 8 }]}>Visibility</Text>
                <View style={styles.chipWrap}>
                  {(['private', 'team', 'department', 'company'] as TaskVisibility[]).map((vis) => {
                    const active = visibility === vis;
                    return (
                      <Pressable
                        key={vis}
                        onPress={() => setVisibility(vis)}
                        style={[
                          styles.chip,
                          { backgroundColor: active ? colors.primary : colors.elevatedSurface, borderColor: active ? colors.primary : colors.border },
                        ]}>
                        <Text style={[TYPOGRAPHY.captionMedium, { color: active ? colors.white : colors.text }]}>{vis}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </ExpandableSection>
        </KeyboardAvoidingView>
      </ScreenContainer>

      {/* Safe-Area Sticky Primary Action Bar */}
      <View
        style={[
          styles.stickyFooter,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(SPACING.md, insets.bottom),
          },
        ]}>
        <PrimaryButton title="Create Task" loading={submitting} onPress={handleSubmit(onSubmit)} />
      </View>

      {/* Project Bottom Sheet */}
      <BottomSheetModal visible={projectSheetVisible} title="Select Project" onClose={() => setProjectSheetVisible(false)}>
        <View style={[styles.searchBox, { backgroundColor: colors.elevatedSurface, borderColor: colors.border }]}>
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={projectSearch}
            onChangeText={setProjectSearch}
            placeholder="Search projects..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>
        {(actor.role === 'cto' || actor.role === 'manager') && isBackendApiEnabled() ? (
          <View style={{ marginBottom: SPACING.md, gap: 8 }}>
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>
              Quick Create Project
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={newProjCode}
                onChangeText={setNewProjCode}
                placeholder="Code (e.g. CORE)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                style={[styles.input, { flex: 0.9, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
              <TextInput
                value={newProjName}
                onChangeText={setNewProjName}
                placeholder="Project Name"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { flex: 1.5, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
            </View>
            <PrimaryButton
              title={creatingProj ? 'Creating...' : '+ Create & Select Project'}
              loading={creatingProj}
              variant="secondary"
              onPress={async () => {
                if (newProjCode.trim().length < 2 || newProjName.trim().length < 2) {
                  showToast({ type: 'warning', title: 'Invalid Project', message: 'Enter a project code and name (min 2 characters).' });
                  return;
                }
                setCreatingProj(true);
                try {
                  const created = await createProjectApi({
                    code: newProjCode.trim().toUpperCase(),
                    name: newProjName.trim(),
                  });
                  await hydrateFromBackend();
                  setProjectId(created.id);
                  setNewProjCode('');
                  setNewProjName('');
                  setProjectSheetVisible(false);
                  showToast({ type: 'success', title: 'Project Created', message: `${created.code} — ${created.name} selected.` });
                } catch (err) {
                  showToast({ type: 'error', title: 'Create Failed', message: err instanceof Error ? err.message : 'Unable to create project.' });
                } finally {
                  setCreatingProj(false);
                }
              }}
            />
          </View>
        ) : null}
        <ScrollView showsVerticalScrollIndicator={false}>
          {filteredProjects.map((p, idx) => (
            <ListRow
              key={p.id}
              title={p.name}
              subtitle={p.code}
              right={p.id === projectId ? <Check size={18} color={colors.primary} /> : null}
              onPress={() => {
                setProjectId(p.id);
                setProjectSheetVisible(false);
              }}
              showDivider={idx < filteredProjects.length - 1}
            />
          ))}
        </ScrollView>
      </BottomSheetModal>

      {/* Priority Bottom Sheet */}
      <BottomSheetModal visible={prioritySheetVisible} title="Select Priority" onClose={() => setPrioritySheetVisible(false)}>
        {(['critical', 'high', 'medium', 'low'] as TaskPriority[]).map((pri, idx, arr) => (
          <ListRow
            key={pri}
            title={PRIORITY_LABELS[pri]}
            right={pri === priority ? <Check size={18} color={colors.primary} /> : null}
            onPress={() => {
              setPriority(pri);
              setPrioritySheetVisible(false);
            }}
            showDivider={idx < arr.length - 1}
          />
        ))}
      </BottomSheetModal>

      {/* Task Type Bottom Sheet (prevents clipped chips) */}
      <BottomSheetModal visible={categorySheetVisible} title="Select Task Type" onClose={() => setCategorySheetVisible(false)}>
        {(isManagementRole
          ? (['individual', 'team', 'assigned', 'delegated', 'parent', 'subtask', 'recurring'] as TaskCategory[])
          : (['individual', 'team', 'subtask', 'recurring'] as TaskCategory[])
        ).map((cat, idx, arr) => (
          <ListRow
            key={cat}
            title={CATEGORY_LABELS[cat]}
            right={cat === category ? <Check size={18} color={colors.primary} /> : null}
            onPress={() => {
              setCategory(cat);
              setIsRecurring(cat === 'recurring');
              setCategorySheetVisible(false);
            }}
            showDivider={idx < arr.length - 1}
          />
        ))}
      </BottomSheetModal>

      {/* Human-Friendly Due Date Bottom Sheet */}
      <BottomSheetModal visible={dateSheetVisible} title="Select Due Date" onClose={() => setDateSheetVisible(false)}>
        {quickDates.map((qd, idx) => (
          <ListRow
            key={qd.value}
            title={qd.label}
            subtitle={qd.value}
            right={dueDate === qd.value ? <Check size={18} color={colors.primary} /> : null}
            onPress={() => {
              setDueDate(qd.value);
              setDateSheetVisible(false);
            }}
            showDivider={idx < quickDates.length - 1}
          />
        ))}
        <View style={{ marginTop: SPACING.md }}>
          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>
            Custom Date (YYYY-MM-DD)
          </Text>
          <TextInput
            value={dueDate}
            onChangeText={setDueDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
          />
        </View>
      </BottomSheetModal>

      {/* Searchable Assignee Sheet */}
      <BottomSheetModal visible={assigneeSheetVisible} title="Select Assignee" onClose={() => setAssigneeSheetVisible(false)}>
        <View style={[styles.searchBox, { backgroundColor: colors.elevatedSurface, borderColor: colors.border }]}>
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={assigneeSearch}
            onChangeText={setAssigneeSearch}
            placeholder="Search authorized employees..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          {filteredAssignees.map((emp, idx) => (
            <ListRow
              key={emp.id}
              left={<Avatar name={emp.name} color={emp.avatarColor} size={32} />}
              title={emp.name}
              subtitle={emp.title}
              right={emp.id === assigneeId ? <Check size={18} color={colors.primary} /> : null}
              onPress={() => {
                setAssigneeId(emp.id);
                setAssigneeSheetVisible(false);
              }}
              showDivider={idx < filteredAssignees.length - 1}
            />
          ))}
        </ScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.xl },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  titleInput: { paddingVertical: 8, marginBottom: 4 },
  descInput: { minHeight: 72, textAlignVertical: 'top', paddingVertical: 6 },
  input: { borderWidth: 1, borderRadius: RADII.sm, paddingHorizontal: SPACING.md, paddingVertical: 11, fontSize: 14, minHeight: 46 },
  textarea: { borderWidth: 1, borderRadius: RADII.sm, padding: SPACING.md, minHeight: 80, textAlignVertical: 'top', fontSize: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADII.full, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  recBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADII.full },
  recPanel: { borderWidth: 1, borderRadius: RADII.sm, padding: SPACING.md, marginTop: SPACING.md, gap: 6 },
  recItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1 },
  simBox: { padding: SPACING.md, borderRadius: RADII.sm, marginTop: SPACING.md },
  warnRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
    gap: 8,
    marginBottom: SPACING.md,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: SPACING.screen,
    paddingTop: SPACING.md,
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  previewThumb: {
    width: 48,
    height: 48,
    borderRadius: RADII.sm,
  },
  screenshotNoteInput: {
    marginTop: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    minHeight: 64,
    fontSize: 14,
    textAlignVertical: 'top',
  },
});
