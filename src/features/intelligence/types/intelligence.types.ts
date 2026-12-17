export type RiskCategory =
  | 'On Track'
  | 'Attention Required'
  | 'At Risk'
  | 'Blocked'
  | 'Overdue'
  | 'Insufficient Data';

export type InsightSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface IntelligenceInsight {
  id: string;
  category: string;
  severity: InsightSeverity;
  title: string;
  explanation: string;
  affectedResource: {
    type: 'task' | 'project' | 'employee' | 'team';
    id: string;
    label: string;
  };
  responsiblePerson: {
    id: string | null;
    name: string;
    role: string | null;
  };
  supportingMetric: string;
  recommendedAction: string;
  actionRoute: string;
  canExecute: boolean;
  requiredPermission: string;
  generatedAt: string;
  dataFreshness: string;
  dataLimitation: string | null;
}

export interface DeliveryPulseSummary {
  onTrack: number;
  attentionRequired: number;
  atRisk: number;
  blocked: number;
  overdue: number;
  insufficientData: number;
  totalEvaluated: number;
}

export interface TaskRiskForecast {
  taskId: string;
  taskCode: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  progressPercent: number;
  assigneeId: string | null;
  assigneeName: string;
  projectId: string | null;
  projectName: string;
  teamId: string | null;
  teamName: string;
  riskCategory: RiskCategory;
  reason: string;
  remainingMinutes: number | null;
  availableCapacityMinutes: number | null;
  competingMinutes: number;
  capacityShortageMinutes: number;
  unmetDependencyCount: number;
  workingDaysLeft: number | null;
  dataLimitation: string | null;
}

export interface ProjectForecastSummary {
  projectId: string;
  projectName: string;
  total: number;
  atRiskOrBlocked: number;
  overdue: number;
  onTrack: number;
}

export interface AssignmentSimulationCandidate {
  employeeId: string;
  employeeCode: string;
  name: string;
  role: string;
  title: string;
  availability: string;
  isCurrentAssignee: boolean;
  availableCapacityMinutes: number;
  baselineAllocatedMinutes: number;
  projectedAllocatedMinutes: number;
  currentUtilizationPercent: number;
  projectedUtilizationPercent: number;
  remainingCapacityMinutes: number;
  capacityShortageMinutes: number;
  wouldExceedCapacity: boolean;
  skillMatchPercent: number | null;
  deadlineFeasible: boolean | null;
  explanation: string;
}

export interface AssignmentSimulationResult {
  readOnlySimulation: boolean;
  taskId: string | null;
  taskCode: string | null;
  requiredMinutes: number;
  dueDate: string | null;
  candidates: AssignmentSimulationCandidate[];
}

export interface DependencyImpactNode {
  id: string;
  taskCode: string;
  title: string;
  status: string;
  dueDate: string | null;
  projectName?: string | null;
  masked: boolean;
}

export interface DependencyImpactResult {
  rootTask: {
    id: string;
    taskCode: string;
    title: string;
    status: string;
    blockerReason: string | null;
    blockedHours: number | null;
    ownerName: string | null;
    assigneeName: string | null;
  };
  upstreamBlockers: DependencyImpactNode[];
  directDependents: DependencyImpactNode[];
  indirectDependents: DependencyImpactNode[];
  totalImpactedCount: number;
  affectedProjects: string[];
}

export interface DelegationTraceNode {
  id: string;
  taskCode: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  progressPercent: number;
  estimatedMinutes: number | null;
  remainingMinutes: number | null;
  assignedRole: string | null;
  assignedEmployee: string;
  isBlocked: boolean;
  blockerReason: string | null;
  childCount: number;
  children: DelegationTraceNode[];
}

export interface DelegationTraceResult {
  rootTaskId: string;
  focusedTaskId: string;
  weightedProgressPercent: number | null;
  hasIncompleteRequiredSubtasks: boolean;
  tree: DelegationTraceNode;
}

export interface ReviewInsightsResult {
  pendingQueueSize: number;
  avgPendingWaitHours: number | null;
  medianPendingWaitHours: number | null;
  oldestPendingWaitHours: number | null;
  reviewedCohortCount: number;
  firstPassApprovalRatePercent: number | null;
  reworkTaskCount: number;
  totalReworkCycles: number;
  avgReviewTurnaroundHours: number | null;
  pendingReviews: {
    taskId: string;
    taskCode: string;
    title: string;
    priority: string;
    assigneeName: string;
    waitingHours: number;
  }[];
}

export interface FocusPlanResult {
  generatedAt: string;
  dailyCapacityMinutes: number;
  plannedFocusMinutes: number;
  remainingDailyCapacityMinutes: number;
  hasScheduleLimitation: boolean;
  scheduleNote: string;
  activeTimer: { task_id: string; status: string; accumulated_seconds: number } | null;
  recommendedNextTask: {
    taskId: string;
    taskCode: string;
    title: string;
    priority: string;
    status: string;
    dueDate: string | null;
    remainingMinutes: number | null;
    suggestedFocusMinutes: number;
    reason: string;
  } | null;
  focusBlocks: {
    taskId: string;
    taskCode: string;
    title: string;
    priority: string;
    status: string;
    dueDate: string | null;
    remainingMinutes: number | null;
    suggestedFocusMinutes: number;
    reason: string;
  }[];
  waitingOnDependencies: {
    taskId: string;
    taskCode: string;
    title: string;
    blockerReason: string;
  }[];
}

export interface DailyBriefResult {
  generatedAt: string;
  role: string;
  greeting: string;
  highlights: string[];
  topActions: IntelligenceInsight[];
}

export interface DailySummaryResult {
  date: string;
  completedTasks: { id: string; taskCode: string; title: string }[];
  workedTasks: { id: string; taskCode: string; title: string; status: string }[];
  recordedMinutes: number;
  workSessionsCount: number;
  reviewsSubmitted: number;
  blockersReported: number;
  suggestedDraftText: string;
  sourceNote: string;
}

export interface EffortAnalysisResult {
  completedSampleSize: number;
  totalEstimatedMinutes: number;
  totalActualMinutes: number;
  aggregateVarianceMinutes: number | null;
  aggregateVariancePercent: number | null;
  note: string;
  items: {
    taskId: string;
    taskCode: string;
    title: string;
    status: string;
    isCompleted: boolean;
    estimatedMinutes: number | null;
    actualMinutes: number;
    remainingMinutes: number | null;
    varianceMinutes: number | null;
    variancePercent: number | null;
  }[];
}

export interface HandoverPreviewResult {
  readOnlyPreview: boolean;
  employee: {
    id: string;
    employeeCode: string;
    name: string;
    role: string;
    title: string;
  };
  activeAssignedCount: number;
  pendingReviewsCount: number;
  blockedTasksCount: number;
  runningTimersCount: number;
  totalRemainingMinutes: number;
  tasksRequiringHandover: {
    taskId: string;
    taskCode: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    remainingMinutes: number | null;
  }[];
  recommendedReplacements: AssignmentSimulationCandidate[];
  handoverChecklist: string[];
}

export interface DashboardIntelligenceResult {
  generatedAt: string;
  role: string;
  deliveryPulse: DeliveryPulseSummary;
  projectForecasts: ProjectForecastSummary[];
  topRisks: TaskRiskForecast[];
  topActions: IntelligenceInsight[];
  reviewInsights: {
    pendingQueueSize: number;
    avgPendingWaitHours: number | null;
    firstPassApprovalRatePercent: number | null;
    reworkTaskCount: number;
    avgReviewTurnaroundHours: number | null;
  };
  dailyBrief: DailyBriefResult;
  focusPlan: FocusPlanResult;
}
