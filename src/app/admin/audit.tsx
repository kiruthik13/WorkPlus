import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Shield } from 'lucide-react-native';
import {
  Badge,
  Card,
  EmptyState,
  ListRow,
  ScreenContainer,
} from '@/components/ui/Primitives';
import { useTheme } from '@/hooks/useTheme';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { AuditLogRecord, fetchAuditLogsApi } from '@/services/api/adminApi';
import { ICON_SIZES, SPACING, TYPOGRAPHY } from '@/theme/tokens';

export default function AdminAuditScreen() {
  const { colors } = useTheme();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isBackendApiEnabled()) return;
    fetchAuditLogsApi()
      .then(setLogs)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load audit logs.'),
      );
  }, []);

  return (
    <ScreenContainer>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <ArrowLeft size={ICON_SIZES.lg} color={colors.text} />
        <Text style={[TYPOGRAPHY.screenTitle, { color: colors.text }]}>
          Audit Activity
        </Text>
      </Pressable>

      {error ? (
        <Text style={[TYPOGRAPHY.caption, { color: colors.error, marginBottom: SPACING.md }]}>
          {error}
        </Text>
      ) : null}

      {logs.length === 0 ? (
        <EmptyState
          icon={<Shield size={22} color={colors.textMuted} />}
          title="No Audit Events Loaded"
          description={
            isBackendApiEnabled()
              ? 'Administrative and lifecycle audit entries will appear here.'
              : 'Connect live backend mode (EXPO_PUBLIC_USE_BACKEND_API=true) to inspect persisted PostgreSQL audit logs.'
          }
        />
      ) : (
        <Card noPadding>
          {logs.map((entry, idx) => (
            <ListRow
              key={entry.id}
              title={entry.action}
              subtitle={`${entry.actor_name ?? 'System'} • ${entry.entity_type} • ${new Date(entry.created_at).toLocaleString()}`}
              right={<Badge label={entry.entity_type} tone="info" />}
              showDivider={idx < logs.length - 1}
            />
          ))}
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.lg },
});
