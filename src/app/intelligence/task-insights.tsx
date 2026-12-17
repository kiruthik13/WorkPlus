import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, GitBranch, Lock, Network } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  ProgressBar,
  ScreenContainer,
  SectionHeader,
  SegmentedControl,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import {
  fetchDelegationTraceApi,
  fetchDependencyImpactApi,
} from '@/features/intelligence/api/intelligenceApi';
import {
  DelegationTraceNode,
  DelegationTraceResult,
  DependencyImpactResult,
} from '@/features/intelligence/types/intelligence.types';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '@/theme/tokens';

function DelegationBranch({
  node,
  depth = 0,
}: {
  node: DelegationTraceNode;
  depth?: number;
}) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(true);

  return (
    <View style={{ marginLeft: depth * 14, marginTop: SPACING.sm }}>
      <Pressable
        onPress={() => (node.children.length > 0 ? setExpanded((v) => !v) : router.push(`/task/${node.id}` as never))}
        style={[styles.treeNode, { backgroundColor: colors.surface, borderColor: node.isBlocked ? colors.error : colors.border }]}>
        <View style={styles.nodeHeader}>
          <Text numberOfLines={1} style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
            {node.taskCode} • {node.title}
          </Text>
          <Badge label={node.status.replace('_', ' ')} tone={node.isBlocked ? 'error' : node.status === 'completed' ? 'success' : 'info'} />
        </View>
        <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
          {node.assignedEmployee} ({node.assignedRole ?? 'role'}) • {node.progressPercent}%
          {node.dueDate ? ` • Due ${node.dueDate}` : ''}
        </Text>
        <ProgressBar value={node.progressPercent} color={node.isBlocked ? colors.error : colors.primary} />
        {node.children.length > 0 ? (
          <Text style={[TYPOGRAPHY.caption, { color: colors.primary, marginTop: 4 }]}>
            {expanded ? 'Hide' : 'Show'} {node.children.length} delegated subtask(s)
          </Text>
        ) : null}
      </Pressable>

      {expanded
        ? node.children.map((ch) => <DelegationBranch key={ch.id} node={ch} depth={depth + 1} />)
        : null}
    </View>
  );
}

export default function TaskInsightsScreen() {
  const { taskId, mode } = useLocalSearchParams<{ taskId?: string; mode?: string }>();
  const { colors } = useTheme();
  const [tab, setTab] = useState<'impact' | 'delegation'>(
    mode === 'delegation' ? 'delegation' : 'impact',
  );
  const [impact, setImpact] = useState<DependencyImpactResult | null>(null);
  const [trace, setTrace] = useState<DelegationTraceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!taskId || !isBackendApiEnabled()) return;
    setLoading(true);
    setError(null);
    try {
      const [imp, tr] = await Promise.all([
        fetchDependencyImpactApi(taskId),
        fetchDelegationTraceApi(taskId),
      ]);
      setImpact(imp);
      setTrace(tr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load task intelligence.');
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (!taskId || !isBackendApiEnabled()) return;
    let cancelled = false;
    Promise.all([fetchDependencyImpactApi(taskId), fetchDelegationTraceApi(taskId)])
      .then(([imp, tr]) => {
        if (cancelled) return;
        setImpact(imp);
        setTrace(tr);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load task intelligence.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  return (
    <ScreenContainer onRefresh={load} refreshing={loading}>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          Task Graph Intelligence
        </Text>
      </Pressable>

      <SegmentedControl
        value={tab}
        onChange={(v) => setTab(v as 'impact' | 'delegation')}
        options={[
          { label: 'Bottleneck Impact', value: 'impact' },
          { label: 'Delegation Trace', value: 'delegation' },
        ]}
      />

      {!isBackendApiEnabled() ? (
        <EmptyState
          icon={<Network size={24} color={colors.primary} />}
          title="Backend Mode Required"
          description="Enable Backend API mode to inspect live dependency impact and delegation trace."
        />
      ) : error ? (
        <Card style={{ marginTop: SPACING.md }}>
          <Text style={[TYPOGRAPHY.body, { color: colors.error }]}>{error}</Text>
        </Card>
      ) : null}

      {tab === 'impact' && impact ? (
        <View style={{ marginTop: SPACING.md, gap: SPACING.sm }}>
          <Card>
            <View style={styles.nodeHeader}>
              <Network size={18} color={colors.primary} />
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                {impact.rootTask.taskCode} • {impact.rootTask.title}
              </Text>
              <Badge
                label={impact.rootTask.status.replace('_', ' ')}
                tone={impact.rootTask.status === 'blocked' ? 'error' : 'info'}
              />
            </View>
            {impact.rootTask.blockerReason ? (
              <Text style={[TYPOGRAPHY.caption, { color: colors.error, marginTop: 6 }]}>
                Blocker: {impact.rootTask.blockerReason}
                {impact.rootTask.blockedHours !== null ? ` (${impact.rootTask.blockedHours}h)` : ''}
              </Text>
            ) : null}
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
              Total Downstream Impact: {impact.totalImpactedCount} task(s)
              {impact.affectedProjects.length > 0 ? ` • Projects: ${impact.affectedProjects.join(', ')}` : ''}
            </Text>
          </Card>

          <SectionHeader title={`Direct Dependents (${impact.directDependents.length})`} />
          {impact.directDependents.length === 0 ? (
            <Card>
              <Text style={[TYPOGRAPHY.caption, { color: colors.textMuted }]}>No direct downstream dependents.</Text>
            </Card>
          ) : (
            impact.directDependents.map((d) => (
              <Pressable
                key={d.id}
                onPress={() => (!d.masked ? router.push(`/task/${d.id}` as never) : undefined)}
                style={[styles.depCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {d.masked ? <Lock size={14} color={colors.textMuted} /> : null}
                <Text style={[TYPOGRAPHY.body, { color: colors.text, flex: 1 }]}>
                  → {d.masked ? d.title : `${d.taskCode} • ${d.title}`}
                </Text>
                <Badge label={d.masked ? 'Restricted' : d.status.replace('_', ' ')} tone="neutral" />
              </Pressable>
            ))
          )}

          {impact.indirectDependents.length > 0 ? (
            <>
              <SectionHeader title={`Indirect Dependents (${impact.indirectDependents.length})`} />
              {impact.indirectDependents.map((d) => (
                <Pressable
                  key={d.id}
                  onPress={() => (!d.masked ? router.push(`/task/${d.id}` as never) : undefined)}
                  style={[styles.depCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, flex: 1 }]}>
                    ↳ {d.masked ? d.title : `${d.taskCode} • ${d.title}`}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
        </View>
      ) : null}

      {tab === 'delegation' && trace ? (
        <View style={{ marginTop: SPACING.md }}>
          <Card style={{ marginBottom: SPACING.sm }}>
            <View style={styles.nodeHeader}>
              <GitBranch size={18} color={colors.primary} />
              <Text style={[TYPOGRAPHY.cardHeading, { color: colors.text, flex: 1 }]}>
                Hierarchical Delegation Trace
              </Text>
              <Badge
                label={trace.weightedProgressPercent !== null ? `${trace.weightedProgressPercent}% Weighted` : 'N/A'}
                tone="info"
              />
            </View>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 4 }]}>
              {trace.hasIncompleteRequiredSubtasks
                ? 'Parent completion gated until all required child tasks complete.'
                : 'All leaf subtasks completed.'}
            </Text>
          </Card>
          <DelegationBranch node={trace.tree} />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.md },
  treeNode: { borderWidth: 1, borderRadius: RADII.lg, padding: SPACING.md },
  nodeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  depCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
