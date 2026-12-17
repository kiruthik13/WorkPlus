import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Check, KeyRound, LogOut, Mail, RotateCcw, Shield, SlidersHorizontal } from 'lucide-react-native';
import {
  Avatar,
  AvailabilityBadge,
  Badge,
  BottomSheetModal,
  Card,
  ListRow,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  SegmentedControl,
} from '@/components/ui/Primitives';
import { NetworkSimulatorSheet } from '@/components/network/NetworkSimulatorSheet';
import { NetworkStatusIndicator } from '@/components/network/NetworkStatusIndicator';
import { useNetworkAccess } from '@/features/network/NetworkAccessProvider';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { DEMO_ACCOUNT_PRESETS } from '@/mock/organization';
import { ROLE_LABELS, ROLE_SHORT_LABELS } from '@/constants/labels';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { ICON_SIZES, SPACING, TYPOGRAPHY } from '@/theme/tokens';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { changeOwnEmailApi } from '@/services/api/adminApi';
import { changePasswordApi } from '@/services/api/authApi';
import { getHomeRouteForRole } from '@/app/_layout';

export function ProfileSettingsView() {
  const { colors } = useTheme();
  const { showConfirm, showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const tasks = useAppStore((s) => s.tasks);
  const themePreference = useAppStore((s) => s.themePreference);
  const setThemePreference = useAppStore((s) => s.setThemePreference);
  const loginWithDemoAccount = useAppStore((s) => s.loginWithDemoAccount);
  const logout = useAppStore((s) => s.logout);
  const resetDemoData = useAppStore((s) => s.resetDemoData);

  const [switchSheetVisible, setSwitchSheetVisible] = useState(false);
  const [networkSimVisible, setNetworkSimVisible] = useState(false);
  const [pwModalVisible, setPwModalVisible] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const hydrateFromBackend = useAppStore((s) => s.hydrateFromBackend);
  const { isSimulatorEnabled } = useNetworkAccess();
  const backendMode = isBackendApiEnabled();

  const actor = employees.find((e) => e.id === activeUserId);
  if (!actor) return null;

  const team = teams.find((t) => t.id === actor.teamId);
  const workload = calculateEmployeeWorkload(actor, tasks);

  const handleSwitchDemo = (employeeId: string) => {
    setSwitchSheetVisible(false);
    const res = loginWithDemoAccount(employeeId, true);
    if (res.ok && res.data) {
      router.replace(getHomeRouteForRole(res.data.role) as never);
    }
  };

  const handleReset = () => {
    showConfirm({
      title: 'Reset Demo Data?',
      message:
        'This restores all 108 tasks, 34 employees, reviews, and notifications to their initial state and signs you out.',
      confirmLabel: 'Reset Data',
      destructive: true,
      onConfirm: async () => {
        await resetDemoData();
        showToast({ type: 'info', title: 'Demo Data Reset', message: 'Restored initial prototype state.' });
        router.replace('/(auth)/welcome' as never);
      },
    });
  };

  const emailChangesUsed = actor.emailChangeCount ?? 0;
  const emailChangesRemaining = Math.max(0, 2 - emailChangesUsed);

  return (
    <ScreenContainer>
      <Card style={{ marginBottom: SPACING.xxl }}>
        <View style={styles.profileTop}>
          <Avatar name={actor.name} color={actor.avatarColor} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>{actor.name}</Text>
            <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>{actor.title}</Text>
            <View style={styles.badgesRow}>
              <Badge label={ROLE_LABELS[actor.role]} tone="primary" />
              <AvailabilityBadge availability={actor.availability} />
            </View>
          </View>
        </View>

        <View style={[styles.metaBox, { backgroundColor: colors.elevatedSurface }]}>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            {actor.email} • {team?.name ?? 'Executive / Cross-Team'}
          </Text>
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
            Capacity: {workload.availableCapacityHours}h/wk • {workload.utilizationPct}% utilized ({workload.activeTaskCount} active)
          </Text>
        </View>
      </Card>

      <View style={{ marginBottom: SPACING.xxl }}>
        <SectionHeader title="Appearance" />
        <SegmentedControl
          value={themePreference}
          onChange={setThemePreference}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
        />
      </View>

      <View style={{ marginBottom: SPACING.xxl }}>
        <SectionHeader title="Workspace & Prototype" />
        <Card noPadding>
          {backendMode ? (
            <ListRow
              left={<Mail size={ICON_SIZES.md} color={colors.primary} />}
              title="Change Email"
              subtitle={
                emailChangesRemaining > 0
                  ? `${emailChangesRemaining} of 2 changes remaining`
                  : 'Limit reached (2/2 changes used)'
              }
              onPress={() => {
                if (emailChangesRemaining <= 0) {
                  showToast({
                    type: 'warning',
                    title: 'Limit Reached',
                    message: 'You have already used all 2 allowed email changes.',
                  });
                  return;
                }
                setNewEmailInput('');
                setEmailModalVisible(true);
              }}
              showChevron
              showDivider
            />
          ) : null}
          {backendMode ? (
            <ListRow
              left={<KeyRound size={ICON_SIZES.md} color={colors.primary} />}
              title="Change Password"
              subtitle="Update your default employee-code password"
              onPress={() => setPwModalVisible(true)}
              showChevron
              showDivider={actor.role === 'cto' || actor.role === 'manager' || isSimulatorEnabled}
            />
          ) : null}
          {actor.role === 'cto' || actor.role === 'manager' ? (
            <ListRow
              left={<Shield size={ICON_SIZES.md} color={colors.primary} />}
              title="Enterprise Administration"
              subtitle="Employee onboarding, governance, settings & audit log"
              onPress={() => router.push('/admin' as never)}
              showChevron
              showDivider={!backendMode || isSimulatorEnabled}
            />
          ) : null}
          {!backendMode ? (
            <ListRow
              left={<Shield size={ICON_SIZES.md} color={colors.primary} />}
              title="Switch Demo Account"
              subtitle="Evaluate CTO, Manager, Team Lead & Member roles"
              onPress={() => setSwitchSheetVisible(true)}
              showChevron
              showDivider
            />
          ) : null}
          {isSimulatorEnabled ? (
            <ListRow
              left={<SlidersHorizontal size={ICON_SIZES.md} color={colors.primary} />}
              title="Dev Network Simulator"
              subtitle="Test intranet, home Wi-Fi, disconnect & server failures"
              right={<NetworkStatusIndicator />}
              onPress={() => setNetworkSimVisible(true)}
              showChevron
              showDivider={!backendMode}
            />
          ) : null}
          {!backendMode ? (
            <ListRow
              left={<RotateCcw size={ICON_SIZES.md} color={colors.warning} />}
              title="Reset Demo Data"
              subtitle="Restore initial mock organization & tasks"
              onPress={handleReset}
              showChevron
            />
          ) : null}
        </Card>
      </View>

      <PrimaryButton
        title="Sign Out"
        variant="danger"
        icon={<LogOut size={16} color={colors.white} />}
        onPress={() => {
          logout();
          router.replace('/(auth)/login' as never);
        }}
      />

      <BottomSheetModal
        visible={switchSheetVisible}
        title="Switch Demo Account"
        onClose={() => setSwitchSheetVisible(false)}>
        <ScrollView showsVerticalScrollIndicator={false}>
          {DEMO_ACCOUNT_PRESETS.map((preset, idx) => {
            const isCurrent = preset.employeeId === actor.id;
            return (
              <ListRow
                key={preset.employeeId}
                title={preset.label}
                subtitle={preset.subtitle}
                right={
                  isCurrent ? (
                    <Check size={18} color={colors.success} />
                  ) : (
                    <Badge label={ROLE_SHORT_LABELS[preset.role]} tone="neutral" />
                  )
                }
                onPress={isCurrent ? undefined : () => handleSwitchDemo(preset.employeeId)}
                showDivider={idx < DEMO_ACCOUNT_PRESETS.length - 1}
              />
            );
          })}
        </ScrollView>
      </BottomSheetModal>
      <NetworkSimulatorSheet visible={networkSimVisible} onClose={() => setNetworkSimVisible(false)} />

      <Modal
        visible={emailModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEmailModalVisible(false)}>
        <View style={[styles.pwOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.pwCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginBottom: 4 }]}>
              Change Login Email
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginBottom: SPACING.md }]}>
              Current: {actor.email} • {emailChangesRemaining} of 2 changes remaining
            </Text>
            <TextInput
              value={newEmailInput}
              onChangeText={setNewEmailInput}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="Enter new company email"
              placeholderTextColor={colors.textMuted}
              style={[styles.pwInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: SPACING.sm }}>
              <PrimaryButton title="Cancel" variant="secondary" onPress={() => setEmailModalVisible(false)} style={{ flex: 1 }} />
              <PrimaryButton
                title={emailSaving ? 'Saving...' : 'Update Email'}
                loading={emailSaving}
                onPress={async () => {
                  const trimmed = newEmailInput.trim().toLowerCase();
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
                    showToast({ type: 'warning', title: 'Invalid Email', message: 'Enter a valid email address.' });
                    return;
                  }
                  if (trimmed === actor.email.toLowerCase()) {
                    showToast({ type: 'warning', title: 'Same Email', message: 'Enter a different email address.' });
                    return;
                  }
                  setEmailSaving(true);
                  try {
                    const res = await changeOwnEmailApi(trimmed);
                    await hydrateFromBackend();
                    setEmailModalVisible(false);
                    setNewEmailInput('');
                    showToast({
                      type: 'success',
                      title: 'Email Updated',
                      message: `Email changed to ${res.email} (${res.remainingChanges} change left).`,
                    });
                  } catch (err) {
                    showToast({ type: 'error', title: 'Failed', message: err instanceof Error ? err.message : 'Unable to update email.' });
                  } finally {
                    setEmailSaving(false);
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>

      <Modal
        visible={pwModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPwModalVisible(false)}>
        <View style={[styles.pwOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.pwCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text, marginBottom: SPACING.md }]}>
              Change Password
            </Text>
            <TextInput
              value={currentPw}
              onChangeText={setCurrentPw}
              secureTextEntry
              placeholder="Current password (or initial Work ID)"
              placeholderTextColor={colors.textMuted}
              style={[styles.pwInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={newPw}
              onChangeText={setNewPw}
              secureTextEntry
              placeholder="New password (min 8 characters)"
              placeholderTextColor={colors.textMuted}
              style={[styles.pwInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <TextInput
              value={confirmNewPw}
              onChangeText={setConfirmNewPw}
              secureTextEntry
              placeholder="Confirm new password"
              placeholderTextColor={colors.textMuted}
              style={[styles.pwInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: SPACING.sm }}>
              <PrimaryButton title="Cancel" variant="secondary" onPress={() => setPwModalVisible(false)} style={{ flex: 1 }} />
              <PrimaryButton
                title={pwSaving ? 'Saving...' : 'Update'}
                loading={pwSaving}
                onPress={async () => {
                  if (!currentPw.trim()) {
                    showToast({ type: 'warning', title: 'Missing Current Password', message: 'Enter your current password.' });
                    return;
                  }
                  if (newPw.length < 8) {
                    showToast({ type: 'warning', title: 'Invalid Password', message: 'New password must be at least 8 characters.' });
                    return;
                  }
                  if (newPw !== confirmNewPw) {
                    showToast({ type: 'warning', title: 'Password Mismatch', message: 'New password and confirmation do not match.' });
                    return;
                  }
                  setPwSaving(true);
                  try {
                    await changePasswordApi(currentPw, newPw);
                    setPwModalVisible(false);
                    setCurrentPw('');
                    setNewPw('');
                    setConfirmNewPw('');
                    showToast({ type: 'success', title: 'Password Updated', message: 'Use your new password on next sign-in.' });
                  } catch (err) {
                    showToast({ type: 'error', title: 'Failed', message: err instanceof Error ? err.message : 'Unable to update password.' });
                  } finally {
                    setPwSaving(false);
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
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  metaBox: { padding: SPACING.md, borderRadius: 10, marginTop: SPACING.lg },
  pwOverlay: { flex: 1, justifyContent: 'center', padding: SPACING.screen },
  pwCard: { width: '100%', maxWidth: 400, alignSelf: 'center' },
  pwInput: { height: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 14, marginBottom: 10 },
});
