import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Plus, Search, UserPlus, Users } from 'lucide-react-native';
import {
  Card,
  EmployeeListRow,
  EmptyState,
  ExpandableSection,
  PrimaryButton,
  ProjectProgressRow,
  ScreenContainer,
  SegmentedControl,
} from '@/components/ui/Primitives';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { getVisibleEmployees, getVisibleTeams } from '@/permissions/rbac';
import { computeTeamWorkloads } from '@/features/analytics/analyticsEngine';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export function TeamsDirectoryView() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const tasks = useAppStore((s) => s.tasks);
  const createTeam = useAppStore((s) => s.createTeam);

  const actor = employees.find((e) => e.id === activeUserId);
  const [tab, setTab] = useState<'teams' | 'directory' | 'hierarchy'>('teams');
  const [search, setSearch] = useState('');
  const [selectedDirManagerId, setSelectedDirManagerId] = useState<string | null>(null);
  const [selectedDirLeadId, setSelectedDirLeadId] = useState<string | null>(null);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamCode, setNewTeamCode] = useState('');
  const [newTeamDept, setNewTeamDept] = useState('Engineering');
  const [selectedLeadId, setSelectedLeadId] = useState(
    () => employees.find((e) => e.role === 'team_lead')?.id ?? '',
  );
  const [selectedManagerId, setSelectedManagerId] = useState(
    () => employees.find((e) => e.role === 'manager')?.id ?? '',
  );
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  const visibleTeams = useMemo(() => (actor ? getVisibleTeams(actor, teams) : []), [actor, teams]);
  const visibleEmployees = useMemo(
    () => (actor ? getVisibleEmployees(actor, employees, teams) : []),
    [actor, employees, teams],
  );
  const teamWorkloads = useMemo(
    () => computeTeamWorkloads(visibleTeams, employees, tasks),
    [visibleTeams, employees, tasks],
  );

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return visibleEmployees;
    return visibleEmployees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q) ||
        e.skills.some((s) => s.toLowerCase().includes(q)),
    );
  }, [visibleEmployees, search]);

  const eligibleInitialMembers = useMemo(() => {
    if (!actor) return [];
    return employees.filter((e) => {
      if (!e.isActive || e.role !== 'member' || e.id === selectedLeadId) return false;
      if (actor.role === 'cto') return true;
      return e.teamId === null || actor.managedTeamIds.includes(e.teamId);
    });
  }, [actor, employees, selectedLeadId]);

  if (!actor) return null;

  const canCreateTeam = actor.role === 'cto' || actor.role === 'manager';
  const effectiveLeadId =
    selectedLeadId || employees.find((e) => e.role === 'team_lead' && e.isActive)?.id || '';
  const effectiveManagerId =
    actor.role === 'manager'
      ? actor.id
      : selectedManagerId || employees.find((e) => e.role === 'manager' && e.isActive)?.id || actor.id;

  const handleCreateTeam = () => {
    if (!effectiveLeadId) {
      showToast({
        type: 'warning',
        title: 'Team Lead Required',
        message: 'Add an active Team Lead first before creating a team.',
      });
      return;
    }
    const res = createTeam({
      name: newTeamName,
      code: newTeamCode,
      description: 'Enterprise engineering team.',
      department: newTeamDept,
      managerId: effectiveManagerId,
      leadId: effectiveLeadId,
      memberIds: selectedMemberIds,
      color: '#5046E5',
    });
    if (!res.ok) {
      showToast({ type: 'error', title: 'Unable to Create Team', message: res.error ?? 'Check required fields.' });
      return;
    }
    showToast({
      type: 'success',
      title: 'Team Created',
      message: `${newTeamName} created with ${selectedMemberIds.length} member(s).`,
    });
    setCreateModalVisible(false);
    setNewTeamName('');
    setNewTeamCode('');
    setSelectedMemberIds([]);
  };

  return (
    <ScreenContainer>
      <DashboardHeader
        title="Organization"
        subtitle={
          actor.role === 'team_lead' || actor.role === 'member'
            ? 'Scoped to your team'
            : `${visibleTeams.length} Teams • ${visibleEmployees.length} People`
        }
        showCreate={false}
      />

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: 'teams', label: 'Teams' },
          { value: 'directory', label: 'People' },
          { value: 'hierarchy', label: 'Hierarchy' },
        ]}
      />

      {tab === 'teams' ? (
        <View style={{ marginTop: SPACING.xl, gap: SPACING.lg }}>
          {canCreateTeam ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton
                title={actor.role === 'cto' ? 'Add Manager' : 'Add Employee'}
                icon={<UserPlus size={16} color={colors.white} />}
                onPress={() => router.push('/admin/provision' as never)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Create Team"
                variant="secondary"
                icon={<Plus size={16} color={colors.primary} />}
                onPress={() => setCreateModalVisible(true)}
                style={{ flex: 1 }}
              />
            </View>
          ) : actor.role === 'team_lead' ? (
            <PrimaryButton
              title="Add Team Member"
              icon={<UserPlus size={16} color={colors.white} />}
              onPress={() => router.push('/admin/provision' as never)}
            />
          ) : null}

          {teamWorkloads.length === 0 ? (
            <EmptyState
              icon={<Users size={22} color={colors.primary} />}
              title="No Teams Assigned"
              description="You are not currently assigned to an engineering team."
            />
          ) : (
            <Card noPadding>
              {teamWorkloads.map(({ team, memberCount, avgUtilizationPct, activeTasksCount }, idx, arr) => {
                const lead = employees.find((e) => e.id === team.leadId);
                return (
                  <ProjectProgressRow
                    key={team.id}
                    name={team.name}
                    meta={`Lead: ${lead?.name ?? 'Unassigned'} • ${memberCount} members • ${activeTasksCount} active`}
                    percentage={avgUtilizationPct}
                    color={avgUtilizationPct > 95 ? colors.error : colors.primary}
                    showDivider={idx < arr.length - 1}
                    onPress={() => router.push(`/team/${team.id}` as never)}
                  />
                );
              })}
            </Card>
          )}
        </View>
      ) : null}

      {tab === 'directory' ? (
        <View style={{ marginTop: SPACING.xl, gap: SPACING.md }}>
          <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Search size={ICON_SIZES.sm} color={colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search people or skills..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>

          {search.trim().length > 0 ? (
            <Card noPadding>
              {filteredEmployees.map((emp, idx) => {
                const workload = calculateEmployeeWorkload(emp, tasks);
                return (
                  <EmployeeListRow
                    key={emp.id}
                    employee={emp}
                    subtitle={`${emp.title} • ${workload.utilizationPct}% utilized`}
                    onPress={() => router.push(`/employee/${emp.id}` as never)}
                    showDivider={idx < filteredEmployees.length - 1}
                  />
                );
              })}
            </Card>
          ) : actor.role === 'cto' ? (
            selectedDirManagerId ? (
              (() => {
                const mgr = visibleEmployees.find((e) => e.id === selectedDirManagerId);
                const mgrTeams = visibleTeams.filter((t) => t.managerId === selectedDirManagerId);
                const mgrTeamIds = new Set(mgrTeams.map((t) => t.id));
                const mgrPeople = visibleEmployees.filter(
                  (e) =>
                    e.id !== selectedDirManagerId &&
                    (e.managerId === selectedDirManagerId ||
                      (e.teamId && mgrTeamIds.has(e.teamId)) ||
                      mgrTeams.some((t) => t.leadId === e.id)),
                );
                return (
                  <View style={{ gap: SPACING.md }}>
                    <Pressable
                      onPress={() => setSelectedDirManagerId(null)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <ArrowLeft size={16} color={colors.primary} />
                      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.primary }]}>
                        All Managers
                      </Text>
                    </Pressable>

                    {mgr ? (
                      <Card noPadding>
                        <EmployeeListRow
                          employee={mgr}
                          subtitle={`${mgr.title} • View Manager Profile`}
                          onPress={() => router.push(`/employee/${mgr.id}` as never)}
                        />
                      </Card>
                    ) : null}

                    {mgrTeams.length > 0 ? (
                      <Card noPadding>
                        {mgrTeams.map((tm, idx) => {
                          const lead = employees.find((e) => e.id === tm.leadId);
                          const count = employees.filter((e) => e.teamId === tm.id && e.isActive).length;
                          return (
                            <ProjectProgressRow
                              key={tm.id}
                              name={tm.name}
                              meta={`Lead: ${lead?.name ?? 'Unassigned'} • ${count} member(s)`}
                              percentage={0}
                              color={colors.primary}
                              onPress={() => router.push(`/team/${tm.id}` as never)}
                              showDivider={idx < mgrTeams.length - 1}
                            />
                          );
                        })}
                      </Card>
                    ) : null}

                    <Card noPadding>
                      {mgrPeople.length === 0 ? (
                        <View style={{ padding: SPACING.lg }}>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                            No Team Leads or Members under this Manager yet.
                          </Text>
                        </View>
                      ) : (
                        mgrPeople.map((emp, idx) => {
                          const workload = calculateEmployeeWorkload(emp, tasks);
                          return (
                            <EmployeeListRow
                              key={emp.id}
                              employee={emp}
                              subtitle={`${emp.title} • ${workload.utilizationPct}% utilized`}
                              onPress={() => router.push(`/employee/${emp.id}` as never)}
                              showDivider={idx < mgrPeople.length - 1}
                            />
                          );
                        })
                      )}
                    </Card>
                  </View>
                );
              })()
            ) : (
              (() => {
                const managers = visibleEmployees.filter((e) => e.role === 'manager');
                return managers.length === 0 ? (
                  <EmptyState
                    icon={<Users size={22} color={colors.primary} />}
                    title="No Managers Yet"
                    description="Use Add Manager to onboard a Manager and build your org."
                  />
                ) : (
                  <Card noPadding>
                    {managers.map((mgr, idx) => {
                      const mgrTeams = visibleTeams.filter((t) => t.managerId === mgr.id);
                      const reportCount = visibleEmployees.filter(
                        (e) => e.managerId === mgr.id || (e.teamId && mgrTeams.some((t) => t.id === e.teamId)),
                      ).length;
                      return (
                        <EmployeeListRow
                          key={mgr.id}
                          employee={mgr}
                          subtitle={`${mgr.title} • ${mgrTeams.length} team(s) • ${reportCount} people`}
                          onPress={() => setSelectedDirManagerId(mgr.id)}
                          showDivider={idx < managers.length - 1}
                        />
                      );
                    })}
                  </Card>
                );
              })()
            )
          ) : actor.role === 'manager' ? (
            selectedDirLeadId ? (
              (() => {
                const lead = visibleEmployees.find((e) => e.id === selectedDirLeadId);
                const leadTeam = visibleTeams.find((t) => t.leadId === selectedDirLeadId);
                const members = visibleEmployees.filter(
                  (e) =>
                    e.id !== selectedDirLeadId &&
                    (e.managerId === selectedDirLeadId || (leadTeam && e.teamId === leadTeam.id)),
                );
                return (
                  <View style={{ gap: SPACING.md }}>
                    <Pressable
                      onPress={() => setSelectedDirLeadId(null)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <ArrowLeft size={16} color={colors.primary} />
                      <Text style={[TYPOGRAPHY.cardHeading, { color: colors.primary }]}>
                        All Team Leads
                      </Text>
                    </Pressable>
                    {lead ? (
                      <Card noPadding>
                        <EmployeeListRow
                          employee={lead}
                          subtitle={`${lead.title} • View Profile`}
                          onPress={() => router.push(`/employee/${lead.id}` as never)}
                        />
                      </Card>
                    ) : null}
                    <Card noPadding>
                      {members.length === 0 ? (
                        <View style={{ padding: SPACING.lg }}>
                          <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                            No members under this Team Lead yet.
                          </Text>
                        </View>
                      ) : (
                        members.map((emp, idx) => {
                          const workload = calculateEmployeeWorkload(emp, tasks);
                          return (
                            <EmployeeListRow
                              key={emp.id}
                              employee={emp}
                              subtitle={`${emp.title} • ${workload.utilizationPct}% utilized`}
                              onPress={() => router.push(`/employee/${emp.id}` as never)}
                              showDivider={idx < members.length - 1}
                            />
                          );
                        })
                      )}
                    </Card>
                  </View>
                );
              })()
            ) : (
              (() => {
                const leads = visibleEmployees.filter(
                  (e) => e.role === 'team_lead' && (e.managerId === actor.id || actor.managedTeamIds.some((tid) => teams.find((t) => t.id === tid)?.leadId === e.id)),
                );
                return leads.length === 0 ? (
                  <Card noPadding>
                    {filteredEmployees.map((emp, idx) => {
                      const workload = calculateEmployeeWorkload(emp, tasks);
                      return (
                        <EmployeeListRow
                          key={emp.id}
                          employee={emp}
                          subtitle={`${emp.title} • ${workload.utilizationPct}% utilized`}
                          onPress={() => router.push(`/employee/${emp.id}` as never)}
                          showDivider={idx < filteredEmployees.length - 1}
                        />
                      );
                    })}
                  </Card>
                ) : (
                  <Card noPadding>
                    {leads.map((lead, idx) => {
                      const leadTeam = visibleTeams.find((t) => t.leadId === lead.id);
                      const count = visibleEmployees.filter(
                        (e) => e.id !== lead.id && (e.managerId === lead.id || (leadTeam && e.teamId === leadTeam.id)),
                      ).length;
                      return (
                        <EmployeeListRow
                          key={lead.id}
                          employee={lead}
                          subtitle={`${leadTeam?.name ?? lead.title} • ${count} member(s)`}
                          onPress={() => setSelectedDirLeadId(lead.id)}
                          showDivider={idx < leads.length - 1}
                        />
                      );
                    })}
                  </Card>
                );
              })()
            )
          ) : (
            <Card noPadding>
              {filteredEmployees.map((emp, idx) => {
                const workload = calculateEmployeeWorkload(emp, tasks);
                return (
                  <EmployeeListRow
                    key={emp.id}
                    employee={emp}
                    subtitle={`${emp.title} • ${workload.utilizationPct}% utilized`}
                    onPress={() => router.push(`/employee/${emp.id}` as never)}
                    showDivider={idx < filteredEmployees.length - 1}
                  />
                );
              })}
            </Card>
          )}
        </View>
      ) : null}

      {tab === 'hierarchy' ? (
        <View style={{ marginTop: SPACING.xl, gap: SPACING.md }}>
          {visibleEmployees
            .filter((e) => e.role === 'cto' || e.role === 'manager' || e.role === 'team_lead')
            .map((leader) => {
              const leadTeamIds = new Set(
                visibleTeams.filter((t) => t.leadId === leader.id).map((t) => t.id),
              );
              const directReports = visibleEmployees.filter(
                (r) =>
                  r.id !== leader.id &&
                  (r.managerId === leader.id ||
                    (leader.role === 'team_lead' && r.teamId !== null && leadTeamIds.has(r.teamId))),
              );
              return (
                <ExpandableSection
                  key={leader.id}
                  title={leader.name}
                  subtitle={`${leader.title} (${leader.role.replace('_', ' ').toUpperCase()}) • ${directReports.length} direct reports`}
                  defaultExpanded={leader.role === 'cto' || leader.role === 'team_lead'}>
                  <View style={{ marginHorizontal: -SPACING.lg, marginVertical: -SPACING.lg }}>
                    {directReports.length === 0 ? (
                      <View style={{ padding: SPACING.lg }}>
                        <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                          No direct reports assigned yet.
                        </Text>
                      </View>
                    ) : (
                      directReports.map((rep, idx) => (
                        <EmployeeListRow
                          key={rep.id}
                          employee={rep}
                          onPress={() => router.push(`/employee/${rep.id}` as never)}
                          showDivider={idx < directReports.length - 1}
                        />
                      ))
                    )}
                  </View>
                </ExpandableSection>
              );
            })}
          {actor.role === 'team_lead' || actor.role === 'member' ? (
            <Card>
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Team Reporting Line</Text>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                Access is scoped to your team. Unrelated teams are isolated by RBAC.
              </Text>
            </Card>
          ) : null}
        </View>
      ) : null}

      <Modal visible={createModalVisible} transparent animationType="fade" onRequestClose={() => setCreateModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginBottom: SPACING.md }]}>
              Create Engineering Team
            </Text>
            <TextInput
              value={newTeamName}
              onChangeText={setNewTeamName}
              placeholder="Team Name (e.g. Data Platform)"
              placeholderTextColor={colors.textMuted}
              style={[styles.modalInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={newTeamCode}
              onChangeText={setNewTeamCode}
              placeholder="Code (e.g. DATA)"
              placeholderTextColor={colors.textMuted}
              style={[styles.modalInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={newTeamDept}
              onChangeText={setNewTeamDept}
              placeholder="Department"
              placeholderTextColor={colors.textMuted}
              style={[styles.modalInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            {actor.role === 'cto' ? (
              <>
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginTop: 4 }]}>Manager</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {employees
                    .filter((e) => e.role === 'manager')
                    .map((mgr) => {
                      const active = mgr.id === selectedManagerId;
                      return (
                        <Pressable
                          key={mgr.id}
                          onPress={() => setSelectedManagerId(mgr.id)}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: active ? colors.primary : colors.border,
                            backgroundColor: active ? colors.primarySoft : colors.elevatedSurface,
                          }}>
                          <Text style={[TYPOGRAPHY.micro, { color: active ? colors.primary : colors.text }]}>{mgr.name}</Text>
                        </Pressable>
                      );
                    })}
                </ScrollView>
              </>
            ) : null}
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginTop: 4 }]}>Team Lead</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {employees
                .filter((e) => e.role === 'team_lead')
                .map((lead) => {
                  const active = lead.id === selectedLeadId;
                  return (
                    <Pressable
                      key={lead.id}
                      onPress={() => setSelectedLeadId(lead.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? colors.primarySoft : colors.elevatedSurface,
                      }}>
                      <Text style={[TYPOGRAPHY.micro, { color: active ? colors.primary : colors.text }]}>{lead.name}</Text>
                    </Pressable>
                  );
                })}
            </ScrollView>
            <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginTop: 4 }]}>
              Initial Members ({selectedMemberIds.length} selected)
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {eligibleInitialMembers.map((mem) => {
                const active = selectedMemberIds.includes(mem.id);
                return (
                  <Pressable
                    key={mem.id}
                    onPress={() =>
                      setSelectedMemberIds((prev) =>
                        prev.includes(mem.id) ? prev.filter((id) => id !== mem.id) : [...prev, mem.id],
                      )
                    }
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primarySoft : colors.elevatedSurface,
                    }}>
                    <Text style={[TYPOGRAPHY.micro, { color: active ? colors.primary : colors.text }]}>{mem.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: SPACING.md }}>
              <PrimaryButton title="Cancel" variant="secondary" onPress={() => setCreateModalVisible(false)} style={{ flex: 1 }} />
              <PrimaryButton title="Create" onPress={handleCreateTeam} style={{ flex: 1 }} />
            </View>
          </Card>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: SPACING.screen },
  modalCard: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 10 },
  modalInput: { borderWidth: 1, borderRadius: RADII.sm, padding: 10, fontSize: 14 },
});
