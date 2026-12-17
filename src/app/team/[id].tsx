import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Lock, Search, UserMinus, UserPlus } from 'lucide-react-native';
import {
  Avatar,
  BottomSheetModal,
  Card,
  EmployeeListRow,
  EmptyState,
  ListRow,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { TaskCard } from '@/components/tasks/TaskCard';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { canManageTeam, canViewTeam, getVisibleTasks } from '@/permissions/rbac';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function TeamDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { showToast, showConfirm } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const addMembersToTeam = useAppStore((s) => s.addMembersToTeam);
  const removeMemberFromTeam = useAppStore((s) => s.removeMemberFromTeam);

  const [manageSheetVisible, setManageSheetVisible] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedAddIds, setSelectedAddIds] = useState<string[]>([]);

  const actor = employees.find((e) => e.id === activeUserId);
  const team = teams.find((t) => t.id === id);

  const teamMembers = useMemo(
    () => (team ? employees.filter((e) => e.teamId === team.id && e.isActive) : []),
    [employees, team],
  );
  const teamTasks = useMemo(() => {
    if (!actor || !team) return [];
    return getVisibleTasks(actor, tasks, employees, teams).filter(
      (t) => !t.isArchived && t.owningTeamId === team.id,
    );
  }, [actor, team, tasks, employees, teams]);

  const eligibleToAdd = useMemo(() => {
    if (!actor || !team) return [];
    const q = memberSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (!e.isActive || e.teamId === team.id || e.id === team.leadId || e.id === team.managerId) return false;
      if (e.role === 'cto' || e.role === 'manager') return false;
      const authorized = actor.role === 'cto' || !e.teamId || actor.managedTeamIds.includes(e.teamId);
      if (!authorized) return false;
      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.title.toLowerCase().includes(q);
    });
  }, [actor, team, employees, memberSearch]);

  if (!actor || !team) return null;

  if (!canViewTeam(actor, team)) {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Back</Text>
        </Pressable>
        <EmptyState
          icon={<Lock size={24} color={colors.error} />}
          title="Team Access Restricted"
          description="You are not authorized to view another team's internal workspace."
        />
      </ScreenContainer>
    );
  }

  const lead = employees.find((e) => e.id === team.leadId);
  const manager = employees.find((e) => e.id === team.managerId);
  const canManage = canManageTeam(actor, team) || actor.role === 'cto';

  const handleConfirmAddMembers = () => {
    const res = addMembersToTeam(team.id, selectedAddIds);
    if (!res.ok) {
      if (res.error?.includes('active task(s)')) {
        showConfirm({
          title: 'Confirm Task Handover',
          message: `${res.error}\n\nProceeding will move the selected member(s) while preserving historical task records.`,
          confirmLabel: 'Confirm Transfer',
          onConfirm: () => {
            const overrideRes = addMembersToTeam(team.id, selectedAddIds, { allowHandoverOverride: true });
            if (overrideRes.ok) {
              showToast({ type: 'success', title: 'Members Added', message: `Added ${selectedAddIds.length} member(s) to ${team.name}.` });
              setSelectedAddIds([]);
              setManageSheetVisible(false);
            } else {
              showToast({ type: 'error', title: 'Cannot Add Members', message: overrideRes.error ?? 'Failed.' });
            }
          },
        });
        return;
      }
      showToast({ type: 'error', title: 'Cannot Add Members', message: res.error ?? 'Select eligible employees.' });
      return;
    }
    showToast({
      type: 'success',
      title: 'Members Added',
      message: `Added ${selectedAddIds.length} member(s) to ${team.name}.`,
    });
    setSelectedAddIds([]);
    setManageSheetVisible(false);
  };

  return (
    <ScreenContainer>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>{team.name}</Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            {team.department} · Manager: {manager?.name} · Lead: {lead?.name}
          </Text>
        </View>
      </View>

      <Card style={{ marginBottom: SPACING.xxl }}>
        <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>{team.description}</Text>
        {canManage ? (
          <PrimaryButton
            title="Add Members to Team"
            variant="secondary"
            icon={<UserPlus size={16} color={colors.primary} />}
            onPress={() => {
              setSelectedAddIds([]);
              setMemberSearch('');
              setManageSheetVisible(true);
            }}
            style={{ marginTop: SPACING.md }}
          />
        ) : null}
      </Card>

      <View style={{ marginBottom: SPACING.xxl }}>
        <SectionHeader title={`Members (${teamMembers.length})`} />
        {teamMembers.length === 0 ? (
          <EmptyState
            icon={<UserPlus size={22} color={colors.primary} />}
            title="No Members Yet"
            description="Tap 'Add Members to Team' above to assign engineers to this team."
          />
        ) : (
          <Card noPadding>
            {teamMembers.map((m, idx) => {
              const w = calculateEmployeeWorkload(m, tasks);
              return (
                <EmployeeListRow
                  key={m.id}
                  employee={m}
                  subtitle={`${m.title} · Utilization: ${w.utilizationPct}%`}
                  right={
                    canManage && m.id !== team.leadId ? (
                      <Pressable
                        onPress={() => {
                          const res = removeMemberFromTeam(team.id, m.id);
                          if (res.ok) {
                            showToast({ type: 'info', title: 'Member Removed', message: `${m.name} removed from ${team.name}.` });
                          } else if (res.error?.includes('active task(s)')) {
                            showConfirm({
                              title: 'Confirm Removal & Handover',
                              message: `${res.error}\n\nHistorical tasks will remain preserved under ${team.name}.`,
                              confirmLabel: 'Remove Member',
                              destructive: true,
                              onConfirm: () => {
                                const overrideRes = removeMemberFromTeam(team.id, m.id, { allowHandoverOverride: true });
                                if (overrideRes.ok) {
                                  showToast({ type: 'info', title: 'Member Removed', message: `${m.name} removed from ${team.name}.` });
                                } else {
                                  showToast({ type: 'error', title: 'Action Blocked', message: overrideRes.error ?? 'Cannot remove member.' });
                                }
                              },
                            });
                          } else {
                            showToast({ type: 'error', title: 'Action Blocked', message: res.error ?? 'Cannot remove member.' });
                          }
                        }}
                        hitSlop={8}
                        style={{ padding: 6 }}>
                        <UserMinus size={16} color={colors.textMuted} />
                      </Pressable>
                    ) : undefined
                  }
                  onPress={() => router.push(`/employee/${m.id}` as never)}
                  showDivider={idx < teamMembers.length - 1}
                />
              );
            })}
          </Card>
        )}
      </View>

      <SectionHeader title={`Team Tasks (${teamTasks.length})`} />
      <Card noPadding>
        {teamTasks.slice(0, 12).map((t, idx, arr) => (
          <TaskCard
            key={t.id}
            task={t}
            assignee={employees.find((e) => e.id === t.assigneeId)}
            project={projects.find((p) => p.id === t.projectId)}
            onPress={() => router.push(`/task/${t.id}` as never)}
            showDivider={idx < arr.length - 1}
          />
        ))}
      </Card>

      <BottomSheetModal
        visible={manageSheetVisible}
        title={`Add Members · ${team.name}`}
        onClose={() => setManageSheetVisible(false)}>
        <View style={[styles.searchBox, { backgroundColor: colors.elevatedSurface, borderColor: colors.border }]}>
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={memberSearch}
            onChangeText={setMemberSearch}
            placeholder="Search eligible employees..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 320 }}>
          {eligibleToAdd.length === 0 ? (
            <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, textAlign: 'center', paddingVertical: 20 }]}>
              No eligible employees available to add.
            </Text>
          ) : (
            eligibleToAdd.map((emp, idx) => {
              const selected = selectedAddIds.includes(emp.id);
              return (
                <ListRow
                  key={emp.id}
                  left={<Avatar name={emp.name} color={emp.avatarColor} size={32} />}
                  title={emp.name}
                  subtitle={emp.teamId ? `${emp.title} · Currently in another team` : `${emp.title} · Unassigned`}
                  right={selected ? <Check size={18} color={colors.primary} /> : null}
                  onPress={() =>
                    setSelectedAddIds((prev) =>
                      prev.includes(emp.id) ? prev.filter((eid) => eid !== emp.id) : [...prev, emp.id],
                    )
                  }
                  showDivider={idx < eligibleToAdd.length - 1}
                />
              );
            })
          )}
        </ScrollView>
        <PrimaryButton
          title={`Add Selected (${selectedAddIds.length})`}
          disabled={selectedAddIds.length === 0}
          onPress={handleConfirmAddMembers}
          style={{ marginTop: SPACING.md }}
        />
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginBottom: SPACING.lg },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: SPACING.lg },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 42,
    gap: 8,
    marginBottom: SPACING.md,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
});
