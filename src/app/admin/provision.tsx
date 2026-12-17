import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import {
  Card,
  ListRow,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { provisionEmployeeApi } from '@/services/api/adminApi';
import { Role } from '@/types/domain';
import { ROLE_SHORT_LABELS } from '@/constants/labels';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function ProvisionEmployeeScreen() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const hydrateFromBackend = useAppStore((s) => s.hydrateFromBackend);

  const actor = employees.find((e) => e.id === activeUserId);
  const isCto = actor?.role === 'cto';
  const isTeamLead = actor?.role === 'team_lead';
  const [employeeCode, setEmployeeCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState<Role>(isCto ? 'manager' : 'member');
  const [teamId, setTeamId] = useState<string | undefined>(isTeamLead ? (actor?.teamId ?? undefined) : undefined);
  const [managerId, setManagerId] = useState<string | undefined>(actor?.id);
  const [weeklyHours, setWeeklyHours] = useState('40');
  const [skillsText, setSkillsText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!actor || (actor.role !== 'cto' && actor.role !== 'manager' && actor.role !== 'team_lead')) {
    return null;
  }

  const effectiveRole: Role = isCto
    ? 'manager'
    : isTeamLead
      ? 'member'
      : role === 'team_lead'
        ? 'team_lead'
        : 'member';
  const allowedRoles: Role[] = isCto
    ? ['manager']
    : isTeamLead
      ? ['member']
      : ['team_lead', 'member'];
  const trimmedCode = employeeCode.trim();
  const isWorkIdValid = /^[0-9]{8}$/.test(trimmedCode);
  const showWorkIdError = trimmedCode.length > 0 && !isWorkIdValid;

  const handleProvision = async () => {
    const hours = Number(weeklyHours);
    if (!trimmedCode || !name.trim() || !email.trim() || !title.trim()) {
      showToast({
        type: 'error',
        title: 'Missing Fields',
        message: 'Work ID (Bio ID), name, company email, and title are required.',
      });
      return;
    }
    if (!isWorkIdValid) {
      showToast({
        type: 'error',
        title: 'Invalid Work ID',
        message: 'Work ID must contain exactly 8 digits.',
      });
      return;
    }
    if (!Number.isFinite(hours) || hours <= 0 || hours > 84) {
      showToast({
        type: 'error',
        title: 'Invalid Capacity',
        message: 'Weekly capacity hours must be between 1 and 84.',
      });
      return;
    }

    if (!isBackendApiEnabled()) {
      showToast({
        type: 'info',
        title: 'Backend Mode Required',
        message: 'Enable EXPO_PUBLIC_USE_BACKEND_API=true to provision real Supabase Auth accounts.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await provisionEmployeeApi({
        employeeCode: trimmedCode,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        title: title.trim(),
        role: effectiveRole,
        teamId: isCto || effectiveRole === 'team_lead' ? undefined : isTeamLead ? (actor.teamId ?? undefined) : teamId,
        managerId: isCto || isTeamLead || effectiveRole === 'team_lead' ? actor.id : managerId ?? actor.id,
        weeklyCapacityMinutes: Math.round(hours * 60),
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      await hydrateFromBackend();
      showToast({
        type: 'success',
        title: isCto ? 'Manager Provisioned' : 'Employee Provisioned',
        message: `${name.trim()} (${trimmedCode}) is provisioned in Auth & PostgreSQL.`,
      });
      router.back();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Provisioning Failed',
        message: err instanceof Error ? err.message : 'Unable to provision employee.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          {isCto ? 'Add Manager' : isTeamLead ? 'Add Team Member' : 'Add Employee'}
        </Text>
      </Pressable>

      <Card style={{ marginBottom: SPACING.lg }}>
        <SectionHeader title="Identity & Role" />
        <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginBottom: 6 }]}>
          Work ID (Bio ID)
        </Text>
        <TextInput
          value={employeeCode}
          onChangeText={(val) => setEmployeeCode(val.replace(/[^0-9]/g, '').slice(0, 8))}
          placeholder="Enter 8-digit Work ID"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          maxLength={8}
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: showWorkIdError ? colors.error : colors.border,
              backgroundColor: colors.elevatedSurface,
            },
          ]}
        />
        {showWorkIdError ? (
          <Text style={[TYPOGRAPHY.caption, { color: colors.error, marginBottom: SPACING.sm }]}>
            Work ID must contain exactly 8 digits.
          </Text>
        ) : null}
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Full Name"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Company Email (name@workpulse.io)"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Designation (e.g. Senior Backend Engineer)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />

        <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary, marginTop: SPACING.sm, marginBottom: 6 }]}>
          Organizational Role
        </Text>
        {isCto || isTeamLead ? (
          <View
            style={[
              styles.chip,
              {
                backgroundColor: colors.primary + '18',
                borderColor: colors.primary,
                alignSelf: 'flex-start',
              },
            ]}>
            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
              {isCto ? 'Manager (Reports directly to CTO)' : 'Team Member (Added to your team)'}
            </Text>
          </View>
        ) : (
          <View style={styles.chipRow}>
            {allowedRoles.map((r) => {
              const active = effectiveRole === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => {
                    setRole(r);
                    if (r === 'team_lead') {
                      setTeamId(undefined);
                      setManagerId(actor.id);
                    }
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.elevatedSurface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}>
                  <Text style={{ color: active ? colors.white : colors.text, fontSize: 13, fontWeight: '600' }}>
                    {ROLE_SHORT_LABELS[r]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>

      <Card style={{ marginBottom: SPACING.lg }}>
        <SectionHeader title={isCto || isTeamLead || effectiveRole === 'team_lead' ? 'Capacity & Skills' : 'Team & Capacity'} />
        {!isCto && !isTeamLead && effectiveRole === 'member'
          ? teams
              .filter((t) => t.managerId === actor.id)
              .map((t, idx, arr) => (
                <ListRow
                  key={t.id}
                  title={t.name}
                  subtitle={t.department}
                  right={teamId === t.id ? <Check size={16} color={colors.primary} /> : null}
                  onPress={() => {
                    setTeamId(t.id);
                    setManagerId(t.leadId);
                  }}
                  showDivider={idx < arr.length - 1}
                />
              ))
          : null}

        <TextInput
          value={weeklyHours}
          onChangeText={setWeeklyHours}
          placeholder="Weekly Capacity Hours (e.g. 40)"
          keyboardType="numeric"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface, marginTop: SPACING.md }]}
        />
        <TextInput
          value={skillsText}
          onChangeText={setSkillsText}
          placeholder="Skills (comma separated, e.g. TypeScript, PostgreSQL)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
      </Card>

      <PrimaryButton
        title={
          submitting
            ? 'Provisioning...'
            : isCto
              ? 'Provision Manager Account'
              : 'Provision Employee Account'
        }
        onPress={handleProvision}
        disabled={submitting || !isWorkIdValid}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.lg },
  input: {
    height: 46,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    marginBottom: SPACING.sm,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.md, borderWidth: 1 },
});
