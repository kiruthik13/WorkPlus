import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Lock } from 'lucide-react-native';
import {
  Avatar,
  AvailabilityBadge,
  Badge,
  BottomSheetModal,
  Card,
  EmptyState,
  ListRow,
  PrimaryButton,
  ProgressBar,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { TaskCard } from '@/components/tasks/TaskCard';
import { EmployeeActivityCard } from '@/components/employee/EmployeeActivityCard';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { canManageTeam, canViewEmployee, getVisibleTasks } from '@/permissions/rbac';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { ROLE_LABELS } from '@/constants/labels';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import {
  activateEmployeeApi,
  deactivateEmployeeApi,
  revokeEmployeeSessionsApi,
  updateEmployeeApi,
} from '@/services/api/adminApi';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function EmployeeProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { showToast, showConfirm } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const transferEmployeeTeam = useAppStore((s) => s.transferEmployeeTeam);
  const hydrateFromBackend = useAppStore((s) => s.hydrateFromBackend);

  const actor = employees.find((e) => e.id === activeUserId);
  const target = employees.find((e) => e.id === id);
  const [transferSheetVisible, setTransferSheetVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editEmployeeCode, setEditEmployeeCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editCapHours, setEditCapHours] = useState('40');
  const [deactivateModalVisible, setDeactivateModalVisible] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const empTasks = useMemo(() => {
    if (!actor || !target) return [];
    return getVisibleTasks(actor, tasks, employees, teams).filter(
      (t) => !t.isArchived && t.assigneeId === target.id,
    );
  }, [actor, target, tasks, employees, teams]);

  if (!actor || !target) return null;

  if (!canViewEmployee(actor, target, employees, teams)) {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Back</Text>
        </Pressable>
        <EmptyState
          icon={<Lock size={24} color={colors.error} />}
          title="Employee Profile Restricted"
          description="You do not have permission to view employees from unrelated teams."
        />
      </ScreenContainer>
    );
  }

  const team = teams.find((t) => t.id === target.teamId);
  const manager = employees.find((e) => e.id === target.managerId);
  const workload = calculateEmployeeWorkload(target, tasks);
  const canTransfer = actor.role === 'cto' || (team ? canManageTeam(actor, team) : false);
  const canEditCapacity =
    isBackendApiEnabled() &&
    (actor.role === 'cto' ||
      (actor.role === 'manager' && (team ? actor.managedTeamIds.includes(team.id) : target.managerId === actor.id)) ||
      (actor.role === 'team_lead' && team?.leadId === actor.id && target.id !== actor.id));

  const eligibleTeams = teams.filter(
    (t) => t.id !== target.teamId && (actor.role === 'cto' || actor.managedTeamIds.includes(t.id)),
  );

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Employee Profile</Text>
      </Pressable>

      <Card style={{ marginBottom: SPACING.xxl }}>
        <View style={styles.topRow}>
          <Avatar name={target.name} color={target.avatarColor} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>{target.name}</Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>{target.title}</Text>
            <View style={styles.badgeRow}>
              <Badge label={ROLE_LABELS[target.role]} tone="primary" />
              <AvailabilityBadge availability={target.availability} />
            </View>
          </View>
        </View>

        <View style={{ marginTop: SPACING.lg, gap: 6 }}>
          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>
            Work ID (Bio ID): {target.employeeCode}
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            {team?.name ?? 'Cross-Team'} • Reports to {manager?.name ?? 'Board'}
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            Capacity: {workload.allocatedRemainingHours}h / {workload.availableCapacityHours}h ({workload.utilizationPct}%)
          </Text>
          <ProgressBar value={workload.utilizationPct} color={workload.isOverallocated ? colors.error : colors.primary} />
        </View>

        <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: SPACING.md }]}>
          Skills: {target.skills.join(' • ')}
        </Text>

        {canTransfer && target.role === 'member' && eligibleTeams.length > 0 ? (
          <PrimaryButton
            title="Transfer to Another Team"
            variant="secondary"
            onPress={() => setTransferSheetVisible(true)}
            style={{ marginTop: SPACING.lg }}
          />
        ) : null}

        {actor.role === 'cto' && isBackendApiEnabled() ? (
          <View style={styles.ctoActions}>
            <PrimaryButton
              title="Edit Employee"
              variant="secondary"
              onPress={() => {
                setEditEmployeeCode(target.employeeCode);
                setEditName(target.name);
                setEditTitle(target.title);
                setEditCapHours(String(target.weeklyCapacityHours));
                setEditModalVisible(true);
              }}
              style={{ flex: 1 }}
            />
            {target.isActive && target.id !== actor.id ? (
              <PrimaryButton
                title="Deactivate"
                variant="danger"
                onPress={() => {
                  setDeactivateReason('');
                  setDeactivateModalVisible(true);
                }}
                style={{ flex: 1 }}
              />
            ) : !target.isActive ? (
              <PrimaryButton
                title={adminBusy ? '...' : 'Activate'}
                onPress={async () => {
                  setAdminBusy(true);
                  try {
                    await activateEmployeeApi(target.id);
                    await hydrateFromBackend();
                    showToast({ type: 'success', title: 'Activated', message: `${target.name} is now active.` });
                  } catch (err) {
                    showToast({ type: 'error', title: 'Failed', message: err instanceof Error ? err.message : 'Unable to activate.' });
                  } finally {
                    setAdminBusy(false);
                  }
                }}
                style={{ flex: 1 }}
              />
            ) : null}
            <PrimaryButton
              title="Revoke Sessions"
              variant="secondary"
              onPress={async () => {
                try {
                  await revokeEmployeeSessionsApi(target.id);
                  showToast({ type: 'info', title: 'Sessions Revoked', message: `Revoked active sessions for ${target.name}.` });
                } catch (err) {
                  showToast({ type: 'error', title: 'Failed', message: err instanceof Error ? err.message : 'Unable to revoke sessions.' });
                }
              }}
              style={{ flex: 1 }}
            />
          </View>
        ) : null}
      </Card>

      <EmployeeActivityCard
        employeeId={target.id}
        employeeName={target.name}
        fallbackCapacityHours={target.weeklyCapacityHours}
        canEditCapacity={canEditCapacity}
        onCapacityUpdated={hydrateFromBackend}
      />

      <SectionHeader title={`Assigned Tasks (${empTasks.length})`} />
      <Card noPadding>
        {empTasks.map((t, idx) => (
          <TaskCard
            key={t.id}
            task={t}
            assignee={target}
            project={projects.find((p) => p.id === t.projectId)}
            onPress={() => router.push(`/task/${t.id}` as never)}
            showDivider={idx < empTasks.length - 1}
          />
        ))}
      </Card>
      <BottomSheetModal
        visible={transferSheetVisible}
        title={`Transfer ${target.name}`}
        onClose={() => setTransferSheetVisible(false)}>
        {eligibleTeams.map((t, idx) => (
          <ListRow
            key={t.id}
            title={t.name}
            subtitle={`${t.department} • ${t.memberIds.length} members`}
            right={t.id === target.teamId ? <Check size={18} color={colors.primary} /> : undefined}
            onPress={() => {
              const res = transferEmployeeTeam(target.id, t.id);
              setTransferSheetVisible(false);
              if (res.ok) {
                showToast({ type: 'success', title: 'Team Updated', message: `${target.name} moved to ${t.name}.` });
              } else if (res.error?.includes('active task(s)')) {
                showConfirm({
                  title: 'Confirm Team Transfer',
                  message: `${res.error}\n\nHistorical tasks will remain with their original team.`,
                  confirmLabel: 'Confirm Transfer',
                  onConfirm: () => {
                    const overrideRes = transferEmployeeTeam(target.id, t.id, { allowHandoverOverride: true });
                    if (overrideRes.ok) {
                      showToast({ type: 'success', title: 'Team Updated', message: `${target.name} moved to ${t.name}.` });
                    } else {
                      showToast({ type: 'error', title: 'Transfer Blocked', message: overrideRes.error ?? 'Unable to transfer.' });
                    }
                  },
                });
              } else {
                showToast({ type: 'error', title: 'Transfer Blocked', message: res.error ?? 'Unable to transfer.' });
              }
            }}
            showDivider={idx < eligibleTeams.length - 1}
          />
        ))}
      </BottomSheetModal>

      <Modal visible={editModalVisible} transparent animationType="fade" onRequestClose={() => setEditModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginBottom: SPACING.md }]}>Edit Employee</Text>
            <TextInput
              value={editEmployeeCode}
              onChangeText={setEditEmployeeCode}
              placeholder="Work ID (Bio ID) — 8 digits"
              keyboardType="number-pad"
              maxLength={8}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Full Name"
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="Designation"
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={editCapHours}
              onChangeText={setEditCapHours}
              keyboardType="numeric"
              placeholder="Weekly Capacity Hours"
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <View style={styles.ctoActions}>
              <PrimaryButton title="Cancel" variant="secondary" onPress={() => setEditModalVisible(false)} style={{ flex: 1 }} />
              <PrimaryButton
                title={adminBusy ? 'Saving...' : 'Save'}
                loading={adminBusy}
                onPress={async () => {
                  const trimmedEditCode = editEmployeeCode.trim();
                  const codeChanged = trimmedEditCode !== target.employeeCode;
                  if (codeChanged && !/^[0-9]{8}$/.test(trimmedEditCode)) {
                    showToast({
                      type: 'error',
                      title: 'Invalid Work ID',
                      message: 'Work ID must contain exactly 8 digits.',
                    });
                    return;
                  }
                  setAdminBusy(true);
                  try {
                    await updateEmployeeApi(target.id, {
                      ...(codeChanged ? { employeeCode: trimmedEditCode } : {}),
                      name: editName.trim(),
                      title: editTitle.trim(),
                      weeklyCapacityMinutes: Math.round(Number(editCapHours) * 60),
                    });
                    await hydrateFromBackend();
                    setEditModalVisible(false);
                    showToast({ type: 'success', title: 'Updated', message: `${editName.trim()} updated.` });
                  } catch (err) {
                    showToast({ type: 'error', title: 'Update Failed', message: err instanceof Error ? err.message : 'Invalid fields.' });
                  } finally {
                    setAdminBusy(false);
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>

      <Modal visible={deactivateModalVisible} transparent animationType="fade" onRequestClose={() => setDeactivateModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginBottom: SPACING.sm }]}>Deactivate {target.name}</Text>
            <TextInput
              value={deactivateReason}
              onChangeText={setDeactivateReason}
              placeholder="Reason for deactivation (min 5 characters)..."
              multiline
              style={[styles.input, { minHeight: 72, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <View style={styles.ctoActions}>
              <PrimaryButton title="Cancel" variant="secondary" onPress={() => setDeactivateModalVisible(false)} style={{ flex: 1 }} />
              <PrimaryButton
                title={adminBusy ? '...' : 'Confirm'}
                variant="danger"
                loading={adminBusy}
                onPress={async () => {
                  setAdminBusy(true);
                  try {
                    await deactivateEmployeeApi(target.id, deactivateReason.trim());
                    await hydrateFromBackend();
                    setDeactivateModalVisible(false);
                    showToast({ type: 'info', title: 'Deactivated', message: `${target.name} deactivated.` });
                  } catch (err) {
                    showToast({ type: 'error', title: 'Failed', message: err instanceof Error ? err.message : 'Unable to deactivate.' });
                  } finally {
                    setAdminBusy(false);
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: SPACING.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  ctoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: SPACING.md },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: SPACING.screen },
  modalCard: { width: '100%', maxWidth: 400, alignSelf: 'center' },
  input: { minHeight: 46, borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 12, fontSize: 14, marginBottom: 10 },
});
