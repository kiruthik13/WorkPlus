import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Card, PrimaryButton, ScreenContainer, SectionHeader } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import {
  fetchOrganizationSettingsApi,
  updateOrganizationSettingsApi,
} from '@/services/api/adminApi';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function CompanySettingsScreen() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const actor = employees.find((e) => e.id === activeUserId);
  const isCto = actor?.role === 'cto';

  const [orgName, setOrgName] = useState('WorkPulse Technologies');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [workingHours, setWorkingHours] = useState('8');
  const [weeklyCapacityHours, setWeeklyCapacityHours] = useState('40');
  const [requireReview, setRequireReview] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isBackendApiEnabled()) return;
    fetchOrganizationSettingsApi()
      .then((s) => {
        setOrgName(s.name);
        setTimezone(s.timezone);
        setWorkingHours(String(s.standard_working_hours));
        setWeeklyCapacityHours(String(Math.round(s.default_weekly_capacity_minutes / 60)));
        setRequireReview(s.require_review_by_default);
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    if (!isCto || !isBackendApiEnabled()) return;
    setSaving(true);
    try {
      await updateOrganizationSettingsApi({
        name: orgName.trim(),
        timezone: timezone.trim(),
        standardWorkingHours: Number(workingHours),
        defaultWeeklyCapacityMinutes: Math.round(Number(weeklyCapacityHours) * 60),
        requireReviewByDefault: requireReview,
      });
      showToast({
        type: 'success',
        title: 'Settings Saved',
        message: 'Company operational policy updated.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          Company Operational Settings
        </Text>
      </Pressable>

      <Card style={{ marginBottom: SPACING.lg }}>
        <SectionHeader title="Organization Defaults" />
        <TextInput
          value={orgName}
          onChangeText={setOrgName}
          editable={isCto}
          placeholder="Organization Name"
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
        <TextInput
          value={timezone}
          onChangeText={setTimezone}
          editable={isCto}
          placeholder="Timezone (e.g. Asia/Kolkata)"
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
        <TextInput
          value={workingHours}
          onChangeText={setWorkingHours}
          editable={isCto}
          keyboardType="numeric"
          placeholder="Standard Working Hours / Day"
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
        <TextInput
          value={weeklyCapacityHours}
          onChangeText={setWeeklyCapacityHours}
          editable={isCto}
          keyboardType="numeric"
          placeholder="Default Weekly Capacity (Hours)"
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />

        <View style={styles.switchRow}>
          <Text style={[TYPOGRAPHY.body, { color: colors.text }]}>
            Require Review by Default
          </Text>
          <Switch
            value={requireReview}
            onValueChange={setRequireReview}
            disabled={!isCto}
          />
        </View>
      </Card>

      {isCto && isBackendApiEnabled() ? (
        <PrimaryButton
          title={saving ? 'Saving...' : 'Save Company Settings'}
          onPress={handleSave}
          disabled={saving}
        />
      ) : null}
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
  },
});
