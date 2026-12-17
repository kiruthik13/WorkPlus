import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Lock, Sliders } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  PrimaryButton,
  ProgressBar,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { useFeedback } from '@/components/ui/FeedbackProvider';
import { useAppStore } from '@/stores/useAppStore';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { simulateAssignmentApi } from '@/features/intelligence/api/intelligenceApi';
import { AssignmentSimulationResult } from '@/features/intelligence/types/intelligence.types';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function WhatIfSimulatorScreen() {
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const { colors } = useTheme();
  const { showToast, showConfirm } = useFeedback();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const tasks = useAppStore((s) => s.tasks);
  const reassignTask = useAppStore((s) => s.reassignTask);
  const hydrateFromBackend = useAppStore((s) => s.hydrateFromBackend);

  const actor = employees.find((e) => e.id === activeUserId);
  const task = taskId ? tasks.find((t) => t.id === taskId) : undefined;

  const [hoursInput, setHoursInput] = useState(
    task?.estimatedHours ? String(Math.max(1, Math.round(task.estimatedHours))) : '8',
  );
  const [skillsInput, setSkillsInput] = useState('');
  const [result, setResult] = useState<AssignmentSimulationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const runSimulation = async () => {
    if (!isBackendApiEnabled()) {
      showToast({
        type: 'info',
        title: 'Backend Mode Required',
        message: 'What-If Assignment Simulator requires Backend API mode.',
      });
      return;
    }
    const hrs = Number(hoursInput);
    if (!Number.isFinite(hrs) || hrs <= 0 || hrs > 400) {
      showToast({ type: 'error', title: 'Invalid Effort', message: 'Enter estimated hours between 1 and 400.' });
      return;
    }
    setLoading(true);
    try {
      const res = await simulateAssignmentApi({
        taskId: task?.id,
        estimatedMinutes: Math.round(hrs * 60),
        dueDate: task?.dueDate,
        requiredSkills: skillsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        teamId: task?.owningTeamId ?? undefined,
      });
      setResult(res);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Simulation Failed',
        message: err instanceof Error ? err.message : 'Unable to simulate assignment.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isBackendApiEnabled() || !actor || actor.role === 'member') return;
    let cancelled = false;
    const hrs = task?.estimatedHours ? Math.max(1, Math.round(task.estimatedHours)) : 8;
    simulateAssignmentApi({
      taskId: task?.id,
      estimatedMinutes: hrs * 60,
      dueDate: task?.dueDate,
      teamId: task?.owningTeamId ?? undefined,
    })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [actor, task?.dueDate, task?.estimatedHours, task?.id, task?.owningTeamId]);

  if (!actor || actor.role === 'member') {
    return (
      <ScreenContainer>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
          <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>What-If Simulator</Text>
        </Pressable>
        <EmptyState
          icon={<Lock size={24} color={colors.error} />}
          title="Authorized Roles Only"
          description="Assignment simulation is available to CTO, Managers, and Team Leads."
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          What-If Assignment Simulator
        </Text>
      </Pressable>

      <Card style={{ marginBottom: SPACING.md }}>
        <SectionHeader title={task ? `${task.code} • ${task.title}` : 'Simulation Parameters'} />
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginBottom: SPACING.sm }]}>
          Read-only simulation: nothing is saved until you explicitly confirm assignment.
        </Text>
        <TextInput
          value={hoursInput}
          onChangeText={setHoursInput}
          keyboardType="numeric"
          placeholder="Estimated Effort (hours)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
        <TextInput
          value={skillsInput}
          onChangeText={setSkillsInput}
          placeholder="Required Skills (comma separated, optional)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.elevatedSurface }]}
        />
        <PrimaryButton
          title={loading ? 'Simulating...' : 'Run What-If Simulation'}
          icon={<Sliders size={16} color={colors.white} />}
          onPress={runSimulation}
          loading={loading}
        />
      </Card>

      {result ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionHeader title={`Eligible Candidates (${result.candidates.length})`} />
          {result.candidates.map((c) => (
            <Card key={c.employeeId}>
              <View style={styles.candTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text }]}>
                    {c.name} {c.isCurrentAssignee ? '(Current)' : ''}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                    {c.title} • {c.employeeCode}
                  </Text>
                </View>
                <Badge
                  label={c.wouldExceedCapacity ? `${c.projectedUtilizationPercent}% OVER` : `${c.projectedUtilizationPercent}%`}
                  tone={c.wouldExceedCapacity ? 'error' : c.projectedUtilizationPercent > 85 ? 'warning' : 'success'}
                />
              </View>

              <View style={{ marginTop: SPACING.sm, gap: 4 }}>
                <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
                  Before: {c.currentUtilizationPercent}% → After: {c.projectedUtilizationPercent}%
                  {c.skillMatchPercent !== null ? ` • Skill Match: ${c.skillMatchPercent}%` : ''}
                </Text>
                <ProgressBar
                  value={Math.min(100, c.projectedUtilizationPercent)}
                  color={c.wouldExceedCapacity ? colors.error : colors.primary}
                />
                <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 2 }]}>
                  {c.explanation}
                </Text>
              </View>

              {task && !c.isCurrentAssignee ? (
                <PrimaryButton
                  title={applyingId === c.employeeId ? 'Assigning...' : `Confirm Assign to ${c.name.split(' ')[0]}`}
                  variant={c.wouldExceedCapacity ? 'secondary' : 'primary'}
                  icon={<Check size={15} color={c.wouldExceedCapacity ? colors.text : colors.white} />}
                  loading={applyingId === c.employeeId}
                  style={{ marginTop: SPACING.sm }}
                  onPress={() => {
                    showConfirm({
                      title: 'Confirm Assignment',
                      message: `Assign ${task.code} to ${c.name}? Projected utilization will be ${c.projectedUtilizationPercent}%.`,
                      confirmLabel: 'Assign',
                      onConfirm: async () => {
                        setApplyingId(c.employeeId);
                        const ok = await reassignTask(task.id, c.employeeId);
                        setApplyingId(null);
                        if (ok) {
                          await hydrateFromBackend();
                          showToast({ type: 'success', title: 'Assigned', message: `${task.code} assigned to ${c.name}.` });
                          router.back();
                        } else {
                          showToast({ type: 'error', title: 'Denied', message: 'Assignment rejected by RBAC.' });
                        }
                      },
                    });
                  }}
                />
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.md },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    marginBottom: SPACING.sm,
  },
  candTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
});
