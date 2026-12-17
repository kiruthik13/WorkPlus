import { useCallback, useEffect, useMemo, useState } from 'react';
import { isBackendApiEnabled } from '@/services/api/apiClient';
import { useAppStore } from '@/stores/useAppStore';
import { getVisibleTasks } from '@/permissions/rbac';
import { calculateEmployeeWorkload } from '@/features/workload/workloadEngine';
import { fetchDashboardIntelligenceApi } from '../api/intelligenceApi';
import {
  DashboardIntelligenceResult,
  InsightSeverity,
  IntelligenceInsight,
  TaskRiskForecast,
} from '../types/intelligence.types';

/**
 * Fetches V4 Dashboard Intelligence.
 * - When EXPO_PUBLIC_USE_BACKEND_API=true: strictly uses the NestJS Intelligence API with NO silent mock fallback.
 * - When in explicit Demo Mode (EXPO_PUBLIC_USE_BACKEND_API=false): derives deterministic local intelligence from Zustand state.
 */
export function useDashboardIntelligence() {
  const backendMode = isBackendApiEnabled();
  const activeUserId = useAppStore((s) => s.activeUserId);
  const employees = useAppStore((s) => s.employees);
  const teams = useAppStore((s) => s.teams);
  const tasks = useAppStore((s) => s.tasks);
  const projects = useAppStore((s) => s.projects);

  const [data, setData] = useState<DashboardIntelligenceResult | null>(null);
  const [loading, setLoading] = useState<boolean>(backendMode);
  const [error, setError] = useState<string | null>(null);

  const demoData = useMemo((): DashboardIntelligenceResult | null => {
    if (backendMode || !activeUserId) return null;
    const actor = employees.find((e) => e.id === activeUserId);
    if (!actor) return null;
    const visible = getVisibleTasks(actor, tasks, employees, teams).filter(
      (t) => !t.isArchived && t.status !== 'cancelled',
    );
    const parentIds = new Set(
      visible.map((t) => t.parentTaskId).filter((id): id is string => Boolean(id)),
    );
    const countable = visible.filter((t) => !parentIds.has(t.id) && t.status !== 'completed');
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);

    const forecasts: TaskRiskForecast[] = countable.map((t) => {
      const assignee = employees.find((e) => e.id === t.assigneeId);
      const proj = projects.find((p) => p.id === t.projectId);
      const tm = teams.find((x) => x.id === t.owningTeamId);
      const isOverdue = Boolean(t.dueDate && t.dueDate < todayStr);
      const estMins = t.estimatedHours ? Math.round(t.estimatedHours * 60) : null;
      const riskCategory = isOverdue
        ? 'Overdue'
        : t.status === 'blocked'
          ? 'Blocked'
          : !estMins || !t.dueDate
            ? 'Insufficient Data'
            : 'On Track';
      return {
        taskId: t.id,
        taskCode: t.code,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate ?? null,
        progressPercent: t.progress,
        assigneeId: t.assigneeId ?? null,
        assigneeName: assignee?.name ?? 'Unassigned',
        projectId: t.projectId ?? null,
        projectName: proj?.name ?? 'General',
        teamId: t.owningTeamId ?? null,
        teamName: tm?.name ?? 'Cross-Team',
        riskCategory,
        reason: isOverdue
          ? `Task passed due date (${t.dueDate}).`
          : t.status === 'blocked'
            ? t.blockerReason ?? 'Blocked.'
            : 'Schedule and capacity on track.',
        remainingMinutes: estMins
          ? Math.max(0, Math.round((estMins * (100 - t.progress)) / 100))
          : null,
        availableCapacityMinutes: assignee
          ? Math.round(calculateEmployeeWorkload(assignee, tasks).availableCapacityHours * 60)
          : null,
        competingMinutes: 0,
        capacityShortageMinutes: 0,
        unmetDependencyCount: t.dependencyIds.length,
        workingDaysLeft: null,
        dataLimitation: null,
      };
    });

    const topActions: IntelligenceInsight[] = forecasts
      .filter((f) => f.riskCategory === 'Overdue' || f.riskCategory === 'Blocked')
      .slice(0, 6)
      .map((f) => ({
        id: `demo-act-${f.taskId}`,
        category: f.riskCategory === 'Overdue' ? 'Overdue Delivery' : 'Blocked Task',
        severity: (f.priority === 'critical' ? 'critical' : 'high') as InsightSeverity,
        title: `${f.riskCategory}: ${f.taskCode}`,
        explanation: f.reason,
        affectedResource: { type: 'task', id: f.taskId, label: f.title },
        responsiblePerson: { id: f.assigneeId, name: f.assigneeName, role: null },
        supportingMetric: f.dueDate ? `Due ${f.dueDate}` : 'Blocked',
        recommendedAction: 'Open task to inspect blocker or update schedule.',
        actionRoute: `/task/${f.taskId}`,
        canExecute: true,
        requiredPermission: 'Authorized task participant',
        generatedAt: nowIso,
        dataFreshness: 'Local Demo Store',
        dataLimitation: null,
      }));

    const myActive = countable.filter(
      (t) => t.assigneeId === actor.id && t.status !== 'blocked' && t.status !== 'in_review',
    );
    const dailyCap = Math.round((actor.weeklyCapacityHours * 60) / 5);

    return {
      generatedAt: nowIso,
      role: actor.role,
      deliveryPulse: {
        onTrack: forecasts.filter((f) => f.riskCategory === 'On Track').length,
        attentionRequired: 0,
        atRisk: 0,
        blocked: forecasts.filter((f) => f.riskCategory === 'Blocked').length,
        overdue: forecasts.filter((f) => f.riskCategory === 'Overdue').length,
        insufficientData: forecasts.filter((f) => f.riskCategory === 'Insufficient Data').length,
        totalEvaluated: forecasts.length,
      },
      projectForecasts: [],
      topRisks: forecasts.filter((f) => f.riskCategory !== 'On Track').slice(0, 6),
      topActions,
      reviewInsights: {
        pendingQueueSize: countable.filter((t) => t.status === 'in_review').length,
        avgPendingWaitHours: null,
        firstPassApprovalRatePercent: null,
        reworkTaskCount: countable.filter((t) => t.status === 'rework_required').length,
        avgReviewTurnaroundHours: null,
      },
      dailyBrief: {
        generatedAt: nowIso,
        role: actor.role,
        greeting: `Good day, ${actor.name}`,
        highlights: [
          `${forecasts.filter((f) => f.riskCategory === 'Overdue').length} overdue and ${forecasts.filter((f) => f.riskCategory === 'Blocked').length} blocked task(s).`,
          `${myActive.length} actionable personal task(s).`,
        ],
        topActions: topActions.slice(0, 4),
      },
      focusPlan: {
        generatedAt: nowIso,
        dailyCapacityMinutes: dailyCap,
        plannedFocusMinutes: 0,
        remainingDailyCapacityMinutes: dailyCap,
        hasScheduleLimitation: true,
        scheduleNote: 'Demo mode focus plan derived from local state.',
        activeTimer: null,
        recommendedNextTask: myActive[0]
          ? {
              taskId: myActive[0].id,
              taskCode: myActive[0].code,
              title: myActive[0].title,
              priority: myActive[0].priority,
              status: myActive[0].status,
              dueDate: myActive[0].dueDate ?? null,
              remainingMinutes: myActive[0].estimatedHours ? Math.round(myActive[0].estimatedHours * 60) : null,
              suggestedFocusMinutes: 120,
              reason: 'Top priority active assignment',
            }
          : null,
        focusBlocks: myActive.slice(0, 5).map((t) => ({
          taskId: t.id,
          taskCode: t.code,
          title: t.title,
          priority: t.priority,
          status: t.status,
          dueDate: t.dueDate ?? null,
          remainingMinutes: t.estimatedHours ? Math.round(t.estimatedHours * 60) : null,
          suggestedFocusMinutes: 120,
          reason: `${t.priority} priority`,
        })),
        waitingOnDependencies: [],
      },
    };
  }, [activeUserId, backendMode, employees, projects, tasks, teams]);

  const load = useCallback(async () => {
    if (!activeUserId || !backendMode) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardIntelligenceApi();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load WorkPulse Intelligence.',
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [activeUserId, backendMode]);

  useEffect(() => {
    if (!activeUserId || !backendMode) return;
    let cancelled = false;
    fetchDashboardIntelligenceApi()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load WorkPulse Intelligence.',
          );
          setData(null);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeUserId, backendMode]);

  return { data: backendMode ? data : demoData, loading, error, refresh: load };
}
