import { apiRequest } from '@/services/api/apiClient';
import {
  AssignmentSimulationResult,
  DailyBriefResult,
  DailySummaryResult,
  DashboardIntelligenceResult,
  DelegationTraceResult,
  DependencyImpactResult,
  EffortAnalysisResult,
  FocusPlanResult,
  HandoverPreviewResult,
  IntelligenceInsight,
  ProjectForecastSummary,
  ReviewInsightsResult,
  TaskRiskForecast,
  DeliveryPulseSummary,
} from '../types/intelligence.types';

export function fetchDashboardIntelligenceApi() {
  return apiRequest<DashboardIntelligenceResult>('/intelligence/dashboard');
}

export function fetchActionsIntelligenceApi() {
  return apiRequest<{ generatedAt: string; totalCount: number; actions: IntelligenceInsight[] }>(
    '/intelligence/actions',
  );
}

export function fetchDeliveryRisksApi() {
  return apiRequest<{
    generatedAt: string;
    timezone: string;
    summary: DeliveryPulseSummary;
    projectForecasts: ProjectForecastSummary[];
    forecasts: TaskRiskForecast[];
  }>('/intelligence/delivery-risks');
}

export function fetchTaskForecastApi(taskId: string) {
  return apiRequest<TaskRiskForecast>(`/intelligence/tasks/${taskId}/forecast`);
}

export function simulateAssignmentApi(payload: {
  taskId?: string;
  estimatedMinutes?: number;
  dueDate?: string;
  requiredSkills?: string[];
  candidateIds?: string[];
  teamId?: string;
  expectedVersion?: number;
}) {
  return apiRequest<AssignmentSimulationResult>('/intelligence/assignment-simulation', {
    method: 'POST',
    body: payload,
  });
}

export function fetchDependencyImpactApi(taskId: string) {
  return apiRequest<DependencyImpactResult>(`/intelligence/tasks/${taskId}/dependency-impact`);
}

export function fetchDelegationTraceApi(taskId: string) {
  return apiRequest<DelegationTraceResult>(`/intelligence/tasks/${taskId}/delegation-trace`);
}

export function fetchReviewInsightsApi() {
  return apiRequest<ReviewInsightsResult>('/intelligence/review-insights');
}

export function fetchFocusPlanApi() {
  return apiRequest<FocusPlanResult>('/intelligence/focus-plan');
}

export function fetchDailyBriefApi() {
  return apiRequest<DailyBriefResult>('/intelligence/daily-brief');
}

export function fetchDailySummaryApi(date?: string) {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest<DailySummaryResult>(`/intelligence/daily-summary${query}`);
}

export function fetchEffortAnalysisApi() {
  return apiRequest<EffortAnalysisResult>('/intelligence/effort-analysis');
}

export function previewHandoverApi(employeeId: string) {
  return apiRequest<HandoverPreviewResult>('/intelligence/handover-preview', {
    method: 'POST',
    body: { employeeId },
  });
}
