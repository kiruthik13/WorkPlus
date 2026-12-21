import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Clock, LogIn, Pencil, PlayCircle, PauseCircle } from 'lucide-react-native';
import { format, parseISO } from 'date-fns';
import { Badge, Card, ListRow, PrimaryButton, ProgressBar, SectionHeader } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import {
  EmployeeActivityResponse,
  fetchEmployeeActivityApi,
  updateEmployeeApi,
} from '@/services/api/adminApi';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

function formatHoursMinutes(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  return `${hrs}h ${mins}m`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not recorded yet';
  try {
    return format(parseISO(iso), 'dd MMM, hh:mm a');
  } catch {
    return iso;
  }
}

interface EmployeeActivityCardProps {
  employeeId: string;
  employeeName: string;
  fallbackCapacityHours: number;
  canEditCapacity: boolean;
  onCapacityUpdated?: () => Promise<void> | void;
}

export function EmployeeActivityCard({
  employeeId,
  employeeName,
  fallbackCapacityHours,
  canEditCapacity,
  onCapacityUpdated,
}: EmployeeActivityCardProps) {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const backendMode = isBackendApiEnabled();

  const [activity, setActivity] = useState<EmployeeActivityResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [capModalVisible, setCapModalVisible] = useState(false);
  const [capInput, setCapInput] = useState(String(fallbackCapacityHours));
  const [savingCap, setSavingCap] = useState(false);

  const load = useCallback(async () => {
    if (!backendMode) return;
    try {
      const data = await fetchEmployeeActivityApi(employeeId);
      setActivity(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activity unavailable.');
    }
  }, [backendMode, employeeId]);

  useEffect(() => {
    if (!backendMode) return;
    let cancelled = false;
    const poll = () => {
      fetchEmployeeActivityApi(employeeId)
        .then((data) => {
          if (!cancelled) {
            setActivity(data);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Activity unavailable.');
          }
        });
    };
    poll();
    const pollId = setInterval(poll, 20000);
    return () => {
      cancelled = true;
      clearInterval(pollId);
    };
  }, [backendMode, employeeId]);

  useEffect(() => {
    if (activity?.activeSession?.status !== 'active') return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [activity?.activeSession?.status]);

  if (!backendMode) return null;

  const activeSession = activity?.activeSession ?? null;
  const startedMs = activeSession?.startedAt ? new Date(activeSession.startedAt).getTime() : 0;
  const liveExtraSeconds =
    activeSession?.status === 'active' && startedMs > 0
      ? Math.max(0, Math.floor((nowMs - startedMs) / 1000))
      : 0;
  const activeSeconds = activeSession
    ? Number(activeSession.accumulatedSeconds ?? 0) + liveExtraSeconds
    : 0;

  const weekLoggedSeconds = Number(activity?.loggedThisWeekMinutes ?? 0) * 60 + activeSeconds;
  const capacityHours = activity?.weeklyCapacityHours ?? fallbackCapacityHours;
  const capacitySeconds = Math.max(1, capacityHours) * 3600;
  const weekPct = Math.min(100, Math.round((weekLoggedSeconds / capacitySeconds) * 100));

  const handleSaveCapacity = async () => {
    const parsed = Number(capInput.trim());
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 168) {
      showToast({
        type: 'error',
        title: 'Invalid Hours',
        message: 'Enter a valid weekly capacity between 1 and 168 hours.',
      });
      return;
    }
    setSavingCap(true);
    try {
      await updateEmployeeApi(employeeId, {
        weeklyCapacityMinutes: Math.round(parsed * 60),
      });
      await load();
      if (onCapacityUpdated) await onCapacityUpdated();
      setCapModalVisible(false);
      showToast({
        type: 'success',
        title: 'Weekly Hours Updated',
        message: `${employeeName}'s weekly target set to ${parsed}h.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Unable to update weekly hours.',
      });
    } finally {
      setSavingCap(false);
    }
  };

  return (
    <View style={{ marginBottom: SPACING.xxl }}>
      <SectionHeader title="Weekly Hours & Activity Log" subtitle="Mon–Sun worked time + live timer" />
      <Card>
        {error && !activity ? (
          <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>{error}</Text>
        ) : (
          <>
            <View style={styles.weekHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted }]}>WORKED THIS WEEK</Text>
                <Text
                  style={[
                    TYPOGRAPHY.sectionHeading,
                    { color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
                  ]}>
                  {formatHoursMinutes(weekLoggedSeconds)}{' '}
                  <Text style={[TYPOGRAPHY.body, { color: colors.textSecondary }]}>
                    / {capacityHours}h
                  </Text>
                </Text>
              </View>
              {canEditCapacity ? (
                <Pressable
                  onPress={() => {
                    setCapInput(String(capacityHours));
                    setCapModalVisible(true);
                  }}
                  style={[
                    styles.editBtn,
                    { borderColor: colors.border, backgroundColor: colors.elevatedSurface },
                  ]}
                  hitSlop={8}>
                  <Pencil size={13} color={colors.primary} />
                  <Text style={[TYPOGRAPHY.captionMedium, { color: colors.primary }]}>Edit Hours</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={{ marginTop: SPACING.sm }}>
              <ProgressBar
                value={weekPct}
                color={weekLoggedSeconds > capacitySeconds ? colors.warning : colors.success}
              />
              <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginTop: 4 }]}>
                {weekPct}% of {capacityHours}h weekly target
                {activeSession
                  ? activeSession.status === 'active'
                    ? ` • Live timer running on ${activeSession.taskCode}`
                    : ` • Paused on ${activeSession.taskCode}`
                  : ''}
              </Text>
            </View>

            <View style={[styles.metaGrid, { borderTopColor: colors.borderSubtle }]}>
              <View style={styles.metaRow}>
                <LogIn size={15} color={colors.primary} />
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>Last Login:</Text>
                <Text style={[TYPOGRAPHY.caption, { color: colors.text, flex: 1, textAlign: 'right' }]}>
                  {formatDateTime(activity?.lastLoginAt ?? null)}
                </Text>
              </View>

              <View style={styles.metaRow}>
                {activeSession?.status === 'active' ? (
                  <PlayCircle size={15} color={colors.success} />
                ) : activeSession?.status === 'paused' ? (
                  <PauseCircle size={15} color={colors.warning} />
                ) : (
                  <Clock size={15} color={colors.textMuted} />
                )}
                <Text style={[TYPOGRAPHY.captionMedium, { color: colors.textSecondary }]}>Work Status:</Text>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  {activeSession ? (
                    <Badge
                      label={
                        activeSession.status === 'active'
                          ? `Working (${formatHoursMinutes(activeSeconds)})`
                          : `Paused (${formatHoursMinutes(activeSeconds)})`
                      }
                      tone={activeSession.status === 'active' ? 'success' : 'warning'}
                    />
                  ) : (
                    <Text style={[TYPOGRAPHY.caption, { color: colors.text }]}>
                      {activity?.lastWorkedAt
                        ? `Last worked ${formatDateTime(activity.lastWorkedAt)}`
                        : 'No work logged yet'}
                    </Text>
                  )}
                </View>
              </View>
            </View>

            {activity && activity.recentLogs.length > 0 ? (
              <View style={[styles.subSection, { borderTopColor: colors.borderSubtle }]}>
                <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginBottom: 4 }]}>
                  RECENT WORK LOGS
                </Text>
                {activity.recentLogs.slice(0, 6).map((log, idx) => (
                  <ListRow
                    key={log.id}
                    title={`${log.taskCode} • ${log.taskTitle}`}
                    subtitle={`${formatDateTime(log.loggedAt)}${log.note ? ` • ${log.note}` : ''}`}
                    right={
                      <Badge
                        label={formatHoursMinutes(log.loggedMinutes * 60)}
                        tone="info"
                      />
                    }
                    onPress={() => router.push(`/task/${log.taskId}` as never)}
                    showDivider={idx < Math.min(activity.recentLogs.length, 6) - 1}
                  />
                ))}
              </View>
            ) : null}

            {activity && activity.recentLogins.length > 0 ? (
              <View style={[styles.subSection, { borderTopColor: colors.borderSubtle }]}>
                <Text style={[TYPOGRAPHY.micro, { color: colors.textMuted, marginBottom: 6 }]}>
                  RECENT LOGINS
                </Text>
                <View style={styles.loginChips}>
                  {activity.recentLogins.slice(0, 5).map((login) => (
                    <View
                      key={login.id}
                      style={[
                        styles.loginChip,
                        { backgroundColor: colors.elevatedSurface, borderColor: colors.borderSubtle },
                      ]}>
                      <Text style={[TYPOGRAPHY.micro, { color: colors.textSecondary }]}>
                        {formatDateTime(login.createdAt)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </Card>

      <Modal
        visible={capModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCapModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <Card style={styles.modalCard}>
            <Text style={[TYPOGRAPHY.sectionHeading, { color: colors.text }]}>
              Edit Weekly Hours
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4, marginBottom: SPACING.md }]}>
              Set {employeeName}&apos;s weekly capacity target (1 to 168 hours).
            </Text>
            <TextInput
              value={capInput}
              onChangeText={setCapInput}
              keyboardType="decimal-pad"
              placeholder="e.g., 40"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface },
              ]}
            />
            <View style={styles.modalActions}>
              <PrimaryButton
                title="Cancel"
                variant="secondary"
                onPress={() => setCapModalVisible(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title={savingCap ? 'Saving...' : 'Save Hours'}
                loading={savingCap}
                onPress={handleSaveCapacity}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  metaGrid: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subSection: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  loginChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  loginChip: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.screen,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: SPACING.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
