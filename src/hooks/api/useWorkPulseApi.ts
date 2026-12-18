import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, isBackendApiEnabled } from '@/services/api/apiClient';
import { useAppStore } from '@/stores/useAppStore';

export const workpulseQueryKeys = {
  tasks: ['workpulse', 'tasks'] as const,
  taskDetail: (id: string) => ['workpulse', 'tasks', id] as const,
  teams: ['workpulse', 'teams'] as const,
  projects: ['workpulse', 'projects'] as const,
  analyticsOverview: ['workpulse', 'analytics', 'overview'] as const,
  notifications: ['workpulse', 'notifications'] as const,
  workload: ['workpulse', 'workload'] as const,
};

export function useBackendTasksQuery() {
  const networkAuthorized = useAppStore((s) => s.networkAuthorized);
  const activeUserId = useAppStore((s) => s.activeUserId);

  return useQuery({
    queryKey: [...workpulseQueryKeys.tasks, activeUserId],
    queryFn: ({ signal }) => apiRequest<unknown[]>('/tasks', { signal }),
    enabled: isBackendApiEnabled() && networkAuthorized && Boolean(activeUserId),
  });
}

export function useBackendAnalyticsQuery() {
  const networkAuthorized = useAppStore((s) => s.networkAuthorized);
  const activeUserId = useAppStore((s) => s.activeUserId);

  return useQuery({
    queryKey: [...workpulseQueryKeys.analyticsOverview, activeUserId],
    queryFn: ({ signal }) =>
      apiRequest<{
        totalCountableTasks: number;
        completedTasks: number;
        completionRatePercent: number;
        onTimeDeliveryRatePercent: number;
        blockedTasks: number;
        overdueTasks: number;
        attentionDistinctTasks: number;
        pendingReviews: number;
      }>('/analytics/overview', { signal }),
    enabled: isBackendApiEnabled() && networkAuthorized && Boolean(activeUserId),
  });
}

export function useBackendTransitionTaskMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      taskId: string;
      toStatus: string;
      version: number;
      reason?: string;
      reviewFeedback?: string;
      revisedProgressPercent?: number;
    }) =>
      apiRequest(`/tasks/${payload.taskId}/transition`, {
        method: 'POST',
        body: {
          toStatus: payload.toStatus,
          version: payload.version,
          reason: payload.reason,
          reviewFeedback: payload.reviewFeedback,
          revisedProgressPercent: payload.revisedProgressPercent,
        },
      }),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: workpulseQueryKeys.tasks });
      void queryClient.invalidateQueries({
        queryKey: workpulseQueryKeys.taskDetail(vars.taskId),
      });
      void queryClient.invalidateQueries({
        queryKey: workpulseQueryKeys.analyticsOverview,
      });
    },
  });
}
