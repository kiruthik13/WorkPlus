import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import {
  Activity,
  ArrowLeft,
  Lock,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react-native';
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  ListRow,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useAppStore } from '@/stores/useAppStore';
import { ROLE_SHORT_LABELS } from '@/constants/labels';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function EnterpriseAdminScreen() {
  const { colors } = useTheme();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const [search, setSearch] = useState('');

  const actor = employees.find((e) => e.id === activeUserId);
  const isAuthorized = actor?.role === 'cto' || actor?.role === 'manager';

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.title.toLowerCase().includes(q)
      );
    });
  }, [employees, search]);

  if (!actor || !isAuthorized) {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>Back</Text>
        </Pressable>
        <EmptyState
          icon={<Lock size={24} color={colors.error} />}
          title="Administration Restricted"
          description="Enterprise administration is restricted to CTO and authorized Managers."
        />
      </ScreenContainer>
    );
  }

  const activeCount = employees.filter((e) => e.isActive).length;

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          Enterprise Administration
        </Text>
      </Pressable>

      <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginBottom: SPACING.xl }]}>
        {actor.role === 'cto'
          ? 'Organization-wide onboarding, access governance, settings & audit'
          : 'Hierarchy-scoped onboarding, team management & audit activity'}
      </Text>

      <View style={styles.section}>
        <SectionHeader title="Governance & Operations" />
        <Card noPadding>
          <ListRow
            left={<UserPlus size={ICON_SIZES.md} color={colors.primary} />}
            title={actor.role === 'cto' ? 'Add Manager' : 'Add Employee'}
            subtitle={
              actor.role === 'cto'
                ? 'Provision a Manager account with 8-digit Work ID (Bio ID)'
                : 'Provision a Team Lead or Member in your hierarchy'
            }
            onPress={() => router.push('/admin/provision' as never)}
            showChevron
            showDivider
          />
          <ListRow
            left={<Activity size={ICON_SIZES.md} color={colors.primary} />}
            title="Administrative Audit Log"
            subtitle="Inspect provisioning, transfers, role & security events"
            onPress={() => router.push('/admin/audit' as never)}
            showChevron
            showDivider
          />
          <ListRow
            left={<Settings size={ICON_SIZES.md} color={colors.primary} />}
            title="Company Operational Settings"
            subtitle="Timezone, working hours, default capacity & review policy"
            right={
              <Badge
                label={actor.role === 'cto' ? 'Editable' : 'Read-Only'}
                tone={actor.role === 'cto' ? 'primary' : 'info'}
              />
            }
            onPress={() => router.push('/admin/settings' as never)}
            showChevron
          />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader
          title={`Employee Directory (${activeCount}/${employees.length} Active)`}
        />
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.elevatedSurface, borderColor: colors.border },
          ]}>
          <Users size={ICON_SIZES.sm} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name, email, or WP code..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>

        <Card noPadding>
          {filteredEmployees.slice(0, 25).map((emp, idx) => {
            const team = teams.find((t) => t.id === emp.teamId);
            return (
              <ListRow
                key={emp.id}
                left={<Avatar name={emp.name} color={emp.avatarColor} size={36} />}
                title={`${emp.name} (${emp.employeeCode})`}
                subtitle={`${emp.title} • ${team?.name ?? 'Executive / Unassigned'}`}
                right={
                  <View style={styles.rightCol}>
                    <Badge
                      label={ROLE_SHORT_LABELS[emp.role]}
                      tone={emp.isActive ? 'primary' : 'error'}
                    />
                    {!emp.isActive ? (
                      <Text style={[TYPOGRAPHY.micro, { color: colors.error, marginTop: 2 }]}>
                        Deactivated
                      </Text>
                    ) : null}
                  </View>
                }
                onPress={() => router.push(`/employee/${emp.id}` as never)}
                showChevron
                showDivider={idx < Math.min(25, filteredEmployees.length) - 1}
              />
            );
          })}
          {filteredEmployees.length === 0 ? (
            <View style={{ padding: SPACING.lg }}>
              <EmptyState
                icon={<ShieldCheck size={20} color={colors.textMuted} />}
                title="No matching employees"
                description="Try clearing your search filter."
              />
            </View>
          ) : null}
        </Card>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: SPACING.sm,
  },
  section: {
    marginBottom: SPACING.xxl,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  rightCol: {
    alignItems: 'flex-end',
  },
});
