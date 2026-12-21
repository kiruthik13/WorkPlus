import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Clock, PauseCircle, PlayCircle } from 'lucide-react-native';
import { Badge, Card, ListRow, SectionHeader } from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { apiRequest, isBackendApiEnabled } from '@/services/api/apiClient';
import { SPACING, TYPOGRAPHY } from '@/theme/tokens';

interface TeamActiveSession {
  id: string;
  task_id: string;
  employee_id: string;
  status: 'active' | 'paused';
  started_at: string;
  accumulated_seconds: number;
  employee_name: string;
  employee_role: string;
  employee_title: string;
  weekly_capacity_minutes?: number;
  week_logged_minutes?: number;
  task_code: string;
  task_title: string;
}

function formatWeekHours(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hrs}h ${mins}m`;
}

function formatElapsed(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LiveWorkingNowCard({ title = 'Live Working Now' }: { title?: string }) {
  const { colors } = useTheme();
  const backendMode = isBackendApiEnabled();
  const [sessions, setSessions] = useState<TeamActiveSession[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!backendMode) return;
    let cancelled = false;
    const poll = () => {
      apiRequest<TeamActiveSession[]>('/work-logs/timer/team-active')
        .then((rows) => {
          if (!cancelled && Array.isArray(rows)) setSessions(rows);
        })
        .catch(() => undefined);
    };
    poll();
    const pollId = setInterval(poll, 20000);
    return () => {
      cancelled = true;
      clearInterval(pollId);
    };
  }, [backendMode]);

  useEffect(() => {
    if (!sessions.some((s) => s.status === 'active')) return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [sessions]);

  if (!backendMode) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title={`${title} (${sessions.length})`}
        subtitle="Auto-refreshes every 20s"
      />
      {sessions.length === 0 ? (
        <Card>
          <View style={styles.emptyRow}>
            <Clock size={16} color={colors.textMuted} />
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, flex: 1 }]}>
              No active work timers running right now.
            </Text>
          </View>
        </Card>
      ) : (
        <Card noPadding>
          {sessions.map((s, idx) => {
            const startedMs = s.started_at ? new Date(s.started_at).getTime() : 0;
            const liveExtra =
              s.status === 'active' && startedMs > 0
                ? Math.max(0, Math.floor((nowMs - startedMs) / 1000))
                : 0;
            const totalSeconds = Number(s.accumulated_seconds ?? 0) + liveExtra;
            const weekSeconds = Number(s.week_logged_minutes ?? 0) * 60 + totalSeconds;
            const capHours = Math.max(1, Math.round(Number(s.weekly_capacity_minutes ?? 2400) / 60));
            const isActive = s.status === 'active';
            return (
              <ListRow
                key={s.id}
                left={
                  isActive ? (
                    <PlayCircle size={18} color={colors.success} />
                  ) : (
                    <PauseCircle size={18} color={colors.warning} />
                  )
                }
                title={s.employee_name}
                subtitle={`${s.task_code} • ${s.task_title}\nWeek: ${formatWeekHours(weekSeconds)} / ${capHours}h`}
                right={
                  <View style={styles.rightWrap}>
                    <Text
                      style={[
                        TYPOGRAPHY.captionMedium,
                        { color: isActive ? colors.success : colors.warning, fontVariant: ['tabular-nums'] },
                      ]}>
                      {formatElapsed(totalSeconds)}
                    </Text>
                    <Badge label={isActive ? 'Working' : 'Paused'} tone={isActive ? 'success' : 'warning'} />
                  </View>
                }
                onPress={() => router.push(`/task/${s.task_id}` as never)}
                showDivider={idx < sessions.length - 1}
              />
            );
          })}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: SPACING.xxl },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rightWrap: { alignItems: 'flex-end', gap: 4 },
});
