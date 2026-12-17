import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Check, FolderKanban, Plus, Users } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  ListRow,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { createProjectApi, updateProjectMembersApi } from '@/services/api/adminApi';
import { ROLE_SHORT_LABELS } from '@/constants/labels';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function ManageProjectsScreen() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const projects = useAppStore((s) => s.projects);
  const teams = useAppStore((s) => s.teams);
  const tasks = useAppStore((s) => s.tasks);
  const hydrateFromBackend = useAppStore((s) => s.hydrateFromBackend);

  const actor = employees.find((e) => e.id === activeUserId);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [selectedCreateIds, setSelectedCreateIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [savingMembers, setSavingMembers] = useState(false);

  const isManagement = actor?.role === 'cto' || actor?.role === 'manager';
  const isTeamLead = actor?.role === 'team_lead';

  const eligibleEmployees = useMemo(() => {
    if (!actor) return [];
    return employees.filter((e) => {
      if (!e.isActive) return false;
      if (actor.role === 'cto') return e.role !== 'cto';
      if (actor.role === 'manager') {
        return (
          e.id === actor.id ||
          e.managerId === actor.id ||
          (e.teamId !== null && actor.managedTeamIds.includes(e.teamId)) ||
          teams.some((t) => t.managerId === actor.id && t.leadId === e.id)
        );
      }
      if (actor.role === 'team_lead') {
        return (
          (actor.teamId && e.teamId === actor.teamId) || e.managerId === actor.id
        );
      }
      return false;
    });
  }, [actor, employees, teams]);

  const visibleProjects = useMemo(() => {
    if (!actor) return [];
    if (isManagement) return projects;
    if (isTeamLead) {
      return projects.filter(
        (p) =>
          p.ownerId === actor.id ||
          (p.memberIds ?? []).includes(actor.id) ||
          (actor.teamId ? p.teamIds.includes(actor.teamId) : false) ||
          tasks.some((t) => t.projectId === p.id && t.assigneeId === actor.id),
      );
    }
    return [];
  }, [actor, isManagement, isTeamLead, projects, tasks]);

  if (!actor || (!isManagement && !isTeamLead)) {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>Projects</Text>
        </Pressable>
        <EmptyState
          icon={<FolderKanban size={24} color={colors.error} />}
          title="Restricted"
          description="Only CTO, Managers, and Team Leads can manage project assignments."
        />
      </ScreenContainer>
    );
  }

  const toggleCreateMember = (id: string) => {
    setSelectedCreateIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleCreateProject = async () => {
    if (newCode.trim().length < 2 || newName.trim().length < 2) {
      showToast({ type: 'warning', title: 'Invalid Input', message: 'Enter project code and name (min 2 chars).' });
      return;
    }
    if (!isBackendApiEnabled()) {
      showToast({ type: 'info', title: 'Backend Required', message: 'Enable Backend API mode to create projects.' });
      return;
    }
    setCreating(true);
    try {
      const created = await createProjectApi({
        code: newCode.trim().toUpperCase(),
        name: newName.trim(),
        description: newDesc.trim(),
        memberIds: selectedCreateIds,
      });
      await hydrateFromBackend();
      setNewCode('');
      setNewName('');
      setNewDesc('');
      setSelectedCreateIds([]);
      showToast({
        type: 'success',
        title: 'Project Created',
        message: `${created.code} — ${created.name} created with ${selectedCreateIds.length} assigned member(s).`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Create Failed',
        message: err instanceof Error ? err.message : 'Unable to create project.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleExistingMember = async (
    projectId: string,
    employeeId: string,
    isCurrentlyAssigned: boolean,
  ) => {
    if (!isBackendApiEnabled()) return;
    setSavingMembers(true);
    try {
      await updateProjectMembersApi(
        projectId,
        isCurrentlyAssigned
          ? { removeMemberIds: [employeeId] }
          : { addMemberIds: [employeeId] },
      );
      await hydrateFromBackend();
      showToast({
        type: 'success',
        title: 'Project Updated',
        message: isCurrentlyAssigned ? 'Member removed from project.' : 'Member added to project.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Unable to update project members.',
      });
    } finally {
      setSavingMembers(false);
    }
  };

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          {isManagement ? 'Projects & Members' : 'Assigned Projects'}
        </Text>
      </Pressable>

      {isManagement ? (
        <Card style={{ marginBottom: SPACING.lg }}>
          <SectionHeader title="Create Project & Assign Team" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={newCode}
              onChangeText={setNewCode}
              placeholder="Code (e.g. ATT)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              style={[styles.input, { flex: 0.9, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Project Name"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { flex: 1.6, color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
          </View>
          <TextInput
            value={newDesc}
            onChangeText={setNewDesc}
            placeholder="Description (optional)"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
          />

          <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>
            Assign Multiple People ({selectedCreateIds.length} selected — Team Leads & Members)
          </Text>
          <View style={styles.chipWrap}>
            {eligibleEmployees.map((emp) => {
              const selected = selectedCreateIds.includes(emp.id);
              return (
                <Pressable
                  key={emp.id}
                  onPress={() => toggleCreateMember(emp.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? colors.primary : colors.elevatedSurface,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}>
                  <Text style={{ color: selected ? colors.white : colors.text, fontSize: 12, fontWeight: '600' }}>
                    {emp.name} ({ROLE_SHORT_LABELS[emp.role]})
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <PrimaryButton
            title={creating ? 'Creating...' : 'Create Project'}
            icon={<Plus size={16} color={colors.white} />}
            loading={creating}
            onPress={handleCreateProject}
            style={{ marginTop: SPACING.md }}
          />
        </Card>
      ) : null}

      <SectionHeader title={`Projects (${visibleProjects.length})`} />
      {visibleProjects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban size={24} color={colors.primary} />}
          title="No Projects Yet"
          description={
            isManagement
              ? 'Create a project above and assign multiple Team Leads or Members.'
              : 'No projects are assigned to you or your team yet.'
          }
        />
      ) : (
        <View style={{ gap: SPACING.md }}>
          {visibleProjects.map((proj) => {
            const assignedIds = proj.memberIds ?? [];
            const isEditing = editingProjectId === proj.id;
            return (
              <Card key={proj.id}>
                <View style={styles.projHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                      {proj.code} • {proj.name}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                      {assignedIds.length} assigned member(s)
                    </Text>
                  </View>
                  <Badge label={proj.status.replace('_', ' ')} tone="info" />
                </View>

                <PrimaryButton
                  title={isEditing ? 'Done Editing' : 'Edit Members (Add / Remove)'}
                  variant="secondary"
                  icon={<Users size={15} color={colors.primary} />}
                  onPress={() => setEditingProjectId(isEditing ? null : proj.id)}
                  style={{ marginTop: SPACING.sm }}
                />

                {isEditing ? (
                  <View style={{ marginTop: SPACING.md }}>
                    {eligibleEmployees.map((emp, idx) => {
                      const assigned = assignedIds.includes(emp.id);
                      return (
                        <ListRow
                          key={emp.id}
                          title={emp.name}
                          subtitle={`${ROLE_SHORT_LABELS[emp.role]} • ${emp.employeeCode}`}
                          right={
                            assigned ? (
                              <Badge label="Assigned ✓" tone="success" />
                            ) : (
                              <Badge label="+ Add" tone="neutral" />
                            )
                          }
                          onPress={
                            savingMembers
                              ? undefined
                              : () => handleToggleExistingMember(proj.id, emp.id, assigned)
                          }
                          showDivider={idx < eligibleEmployees.length - 1}
                        />
                      );
                    })}
                  </View>
                ) : assignedIds.length > 0 ? (
                  <View style={[styles.chipWrap, { marginTop: SPACING.sm }]}>
                    {assignedIds.map((id) => {
                      const emp = employees.find((e) => e.id === id);
                      if (!emp) return null;
                      return (
                        <View
                          key={id}
                          style={[
                            styles.chip,
                            { backgroundColor: colors.elevatedSurface, borderColor: colors.border },
                          ]}>
                          <Check size={12} color={colors.success} />
                          <Text style={{ color: colors.text, fontSize: 12 }}>{emp.name}</Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.lg },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    marginBottom: SPACING.sm,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  projHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
