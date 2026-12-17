import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, CalendarCheck2, FileText, Plus } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  SegmentedControl,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import {
  fetchDailySummaryApi,
  fetchFocusPlanApi,
} from '@/features/intelligence/api/intelligenceApi';
import { useDashboardIntelligence } from '@/features/intelligence/hooks/useIntelligence';
import {
  DailySummaryResult,
  FocusPlanResult,
} from '@/features/intelligence/types/intelligence.types';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function FocusAndSummaryScreen() {
  const { colors } = useTheme();
  const { showToast } = useFeedback();
  const backendMode = isBackendApiEnabled();
  const demoFallback = useDashboardIntelligence();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const projects = useAppStore((s) => s.projects);
  const createTask = useAppStore((s) => s.createTask);
  const actor = employees.find((e) => e.id === activeUserId);

  const [tab, setTab] = useState<'focus' | 'summary' | 'meeting'>('focus');
  const [focus, setFocus] = useState<FocusPlanResult | null>(null);
  const [summary, setSummary] = useState<DailySummaryResult | null>(null);
  const [draftText, setDraftText] = useState('');
  const [meetingNotes, setMeetingNotes] = useState('');
  const [parsedItems, setParsedItems] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!backendMode) {
      if (demoFallback.data) {
        setFocus(demoFallback.data.focusPlan);
      }
      return;
    }
    setLoading(true);
    try {
      const [fp, sm] = await Promise.all([fetchFocusPlanApi(), fetchDailySummaryApi()]);
      setFocus(fp);
      setSummary(sm);
      setDraftText(sm.suggestedDraftText);
    } finally {
      setLoading(false);
    }
  }, [backendMode, demoFallback.data]);

  useEffect(() => {
    if (!backendMode) return;
    let cancelled = false;
    Promise.all([fetchFocusPlanApi(), fetchDailySummaryApi()])
      .then(([fp, sm]) => {
        if (cancelled) return;
        setFocus(fp);
        setSummary(sm);
        setDraftText(sm.suggestedDraftText);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [backendMode]);

  const activeFocus = backendMode ? focus : (demoFallback.data?.focusPlan ?? null);

  const handleParseMeetingNotes = () => {
    const lines = meetingNotes
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((l) => l.length >= 4);
    setParsedItems(Array.from(new Set(lines)).slice(0, 10));
  };

  const handleConfirmMeetingTasks = async () => {
    if (!activeUserId || parsedItems.length === 0) return;
    setCreating(true);
    let createdCount = 0;
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    for (const title of parsedItems) {
      const res = await createTask({
        title,
        description: 'Created from Meeting Action Items assistant.',
        category: 'individual',
        priority: 'medium',
        projectId: projects[0]?.id ?? 'proj-1',
        owningTeamId: actor?.teamId ?? 'team-1',
        startDate: today,
        dueDate: due,
        estimatedHours: 2,
        ownerId: activeUserId,
        assigneeId: activeUserId,
        visibility: 'private',
        requiresReview: false,
      });
      if (res.ok) createdCount += 1;
    }
    setCreating(false);
    setParsedItems([]);
    setMeetingNotes('');
    showToast({
      type: 'success',
      title: 'Action Items Created',
      message: `${createdCount} personal task(s) added from meeting notes.`,
    });
  };

  return (
    <ScreenContainer onRefresh={load} refreshing={loading}>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          Focus & Daily Workflow
        </Text>
      </Pressable>

      <SegmentedControl
        value={tab}
        onChange={(v) => setTab(v as 'focus' | 'summary' | 'meeting')}
        options={[
          { label: 'Focus Plan', value: 'focus' },
          { label: 'EOD Summary', value: 'summary' },
          { label: 'Meeting Items', value: 'meeting' },
        ]}
      />

      {tab === 'focus' && activeFocus ? (
        <View style={{ marginTop: SPACING.md, gap: SPACING.sm }}>
          <Card>
            <View style={styles.row}>
              <CalendarCheck2 size={18} color={colors.primary} />
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                Today&apos;s Capacity: {Math.round((activeFocus.dailyCapacityMinutes / 60) * 10) / 10}h
              </Text>
              <Badge
                label={`${Math.round((activeFocus.remainingDailyCapacityMinutes / 60) * 10) / 10}h free`}
                tone="info"
              />
            </View>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 4 }]}>
              {activeFocus.scheduleNote}
            </Text>
          </Card>

          <SectionHeader title={`Prioritized Focus Blocks (${activeFocus.focusBlocks.length})`} />
          {activeFocus.focusBlocks.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck2 size={24} color={colors.success} />}
              title="No Active Tasks"
              description="You have no unblocked tasks in your queue."
            />
          ) : (
            activeFocus.focusBlocks.map((b) => (
              <Pressable
                key={b.taskId}
                onPress={() => router.push(`/task/${b.taskId}` as never)}
                style={[styles.blockCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <Text numberOfLines={1} style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                    {b.taskCode} • {b.title}
                  </Text>
                  <Badge label={`${Math.round((b.suggestedFocusMinutes / 60) * 10) / 10}h`} tone="primary" />
                </View>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                  {b.reason}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      ) : null}

      {tab === 'summary' ? (
        <View style={{ marginTop: SPACING.md, gap: SPACING.sm }}>
          {!summary ? (
            <EmptyState
              icon={<FileText size={24} color={colors.primary} />}
              title="Backend Mode Required"
              description="End-of-day work summaries derive from server-authoritative work logs and transitions."
            />
          ) : (
            <Card>
              <View style={styles.row}>
                <FileText size={18} color={colors.primary} />
                <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                  End-of-Day Draft ({summary.date})
                </Text>
              </View>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 4 }]}>
                {summary.sourceNote}
              </Text>
              <TextInput
                value={draftText}
                onChangeText={setDraftText}
                multiline
                style={[styles.textArea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
              />
              <PrimaryButton
                title="Open Weekly Reports"
                variant="secondary"
                onPress={() => router.push('/(member)/profile' as never)}
              />
            </Card>
          )}
        </View>
      ) : null}

      {tab === 'meeting' ? (
        <View style={{ marginTop: SPACING.md, gap: SPACING.sm }}>
          <Card>
            <SectionHeader title="Manual Meeting Action Items" />
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginBottom: SPACING.sm }]}>
              Paste bulleted action items below to preview draft personal tasks before confirming creation.
            </Text>
            <TextInput
              value={meetingNotes}
              onChangeText={setMeetingNotes}
              multiline
              placeholder={'- Finalize API schema\n- Review QA test plan'}
              placeholderTextColor={colors.textMuted}
              style={[styles.textArea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
            />
            <PrimaryButton title="Extract Draft Tasks" variant="secondary" onPress={handleParseMeetingNotes} />
          </Card>

          {parsedItems.length > 0 ? (
            <Card>
              <SectionHeader title={`Draft Tasks (${parsedItems.length})`} />
              {parsedItems.map((item, idx) => (
                <Text key={idx} style={[TYPOGRAPHY.body, { color: colors.text, marginBottom: 4 }]}>
                  {idx + 1}. {item}
                </Text>
              ))}
              <PrimaryButton
                title={creating ? 'Creating...' : 'Confirm & Create Tasks'}
                icon={<Plus size={16} color={colors.white} />}
                loading={creating}
                onPress={handleConfirmMeetingTasks}
                style={{ marginTop: SPACING.sm }}
              />
            </Card>
          ) : null}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  blockCard: { borderWidth: 1, borderRadius: RADII.lg, padding: SPACING.md },
  textArea: {
    minHeight: 120,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    fontSize: 14,
    textAlignVertical: 'top',
    marginVertical: SPACING.sm,
  },
});
