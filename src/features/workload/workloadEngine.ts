import { Employee, Task } from '@/types/domain';
import { differenceInCalendarDays, parseISO } from 'date-fns';

export interface EmployeeWorkloadSummary {
  employeeId: string;
  availableCapacityHours: number;
  allocatedEstimatedHours: number;
  allocatedRemainingHours: number;
  remainingCapacityHours: number;
  utilizationPct: number;
  activeTaskCount: number;
  isOverallocated: boolean;
  isUnallocated: boolean;
}

const ACTIVE_WORKLOAD_STATUSES = new Set([
  'todo',
  'in_progress',
  'blocked',
  'in_review',
  'rework_required',
]);

export function calculateEmployeeWorkload(employee: Employee, allTasks: Task[]): EmployeeWorkloadSummary {
  const availableCapacityHours = Math.max(0, employee.weeklyCapacityHours - employee.plannedLeaveHours);

  // Avoid double-counting parent tasks if they also have subtasks assigned to the same person
  const parentIdsWithSubtasks = new Set(
    allTasks.filter((t) => t.parentTaskId !== null && !t.isArchived).map((t) => t.parentTaskId!),
  );

  const activeTasks = allTasks.filter(
    (t) =>
      !t.isArchived &&
      t.assigneeId === employee.id &&
      ACTIVE_WORKLOAD_STATUSES.has(t.status) &&
      !parentIdsWithSubtasks.has(t.id),
  );

  let allocatedEstimatedHours = 0;
  let allocatedRemainingHours = 0;

  for (const task of activeTasks) {
    if (task.estimatedHours !== null && task.estimatedHours > 0) {
      allocatedEstimatedHours += task.estimatedHours;
      allocatedRemainingHours += Math.max(0, task.estimatedHours - task.actualHours);
    }
  }

  const remainingCapacityHours = Math.max(0, availableCapacityHours - allocatedRemainingHours);
  const utilizationPct =
    availableCapacityHours > 0 ? Math.round((allocatedRemainingHours / availableCapacityHours) * 100) : 0;

  return {
    employeeId: employee.id,
    availableCapacityHours,
    allocatedEstimatedHours,
    allocatedRemainingHours,
    remainingCapacityHours,
    utilizationPct,
    activeTaskCount: activeTasks.length,
    isOverallocated: availableCapacityHours > 0 ? allocatedRemainingHours > availableCapacityHours : allocatedRemainingHours > 0,
    isUnallocated: activeTasks.length === 0 && availableCapacityHours > 0,
  };
}

export interface AssignmentSimulationResult {
  employee: Employee;
  currentUtilizationPct: number;
  projectedUtilizationPct: number;
  currentRemainingCapacity: number;
  projectedRemainingCapacity: number;
  wouldExceedCapacity: boolean;
  warningMessage: string | null;
}

export function simulateTaskAssignment(
  employee: Employee,
  candidateEstimatedHours: number | null,
  allTasks: Task[],
): AssignmentSimulationResult {
  const summary = calculateEmployeeWorkload(employee, allTasks);
  const addedHours = candidateEstimatedHours && candidateEstimatedHours > 0 ? candidateEstimatedHours : 0;
  const projectedAllocated = summary.allocatedRemainingHours + addedHours;
  const projectedUtilizationPct =
    summary.availableCapacityHours > 0
      ? Math.round((projectedAllocated / summary.availableCapacityHours) * 100)
      : addedHours > 0
        ? 100
        : 0;
  const projectedRemainingCapacity = Math.max(0, summary.availableCapacityHours - projectedAllocated);
  const wouldExceedCapacity =
    summary.availableCapacityHours > 0
      ? projectedAllocated > summary.availableCapacityHours
      : addedHours > 0;

  let warningMessage: string | null = null;
  if (employee.availability === 'on_leave') {
    warningMessage = `${employee.name} is currently on leave (${employee.plannedLeaveHours}h planned leave).`;
  } else if (wouldExceedCapacity) {
    warningMessage = `Assigning ${addedHours}h will push ${employee.name} to ${projectedUtilizationPct}% capacity (${projectedAllocated}h / ${summary.availableCapacityHours}h).`;
  }

  return {
    employee,
    currentUtilizationPct: summary.utilizationPct,
    projectedUtilizationPct,
    currentRemainingCapacity: summary.remainingCapacityHours,
    projectedRemainingCapacity,
    wouldExceedCapacity,
    warningMessage,
  };
}

export interface RecommendationWeights {
  skillMatch: number;
  availableCapacity: number;
  experience: number;
  deadlineFeasibility: number;
}

export const DEFAULT_RECOMMENDATION_WEIGHTS: RecommendationWeights = {
  skillMatch: 0.4,
  availableCapacity: 0.3,
  experience: 0.15,
  deadlineFeasibility: 0.15,
};

export interface EmployeeRecommendation {
  employee: Employee;
  matchScore: number; // 0-100
  matchedSkills: string[];
  availableCapacityHours: number;
  utilizationPct: number;
  explanation: string;
  concerns: string[];
}

export function recommendEmployeesForTask(
  params: {
    requiredSkills: string[];
    estimatedHours: number | null;
    dueDate: string;
  },
  authorizedEmployees: Employee[],
  allTasks: Task[],
  weights: RecommendationWeights = DEFAULT_RECOMMENDATION_WEIGHTS,
): EmployeeRecommendation[] {
  const normalizedRequired = params.requiredSkills.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const daysLeft = Math.max(1, differenceInCalendarDays(parseISO(params.dueDate), new Date()));
  const neededHours = params.estimatedHours ?? 4;

  const results: EmployeeRecommendation[] = authorizedEmployees
    .filter((e) => e.isActive)
    .map((emp) => {
      const workload = calculateEmployeeWorkload(emp, allTasks);
      const empSkillsLower = emp.skills.map((s) => s.toLowerCase());
      const matchedSkills = emp.skills.filter((s) => normalizedRequired.includes(s.toLowerCase()));

      // 1. Skill score (0-1)
      const skillScore =
        normalizedRequired.length === 0
          ? 0.75
          : normalizedRequired.filter((req) => empSkillsLower.some((es) => es.includes(req) || req.includes(es))).length /
            normalizedRequired.length;

      // 2. Capacity score (0-1)
      const capacityScore =
        workload.availableCapacityHours > 0
          ? Math.max(0, Math.min(1, workload.remainingCapacityHours / workload.availableCapacityHours))
          : 0;

      // 3. Experience score (0-1, capped at 10 years)
      const expScore = Math.min(1, emp.experienceYears / 10);

      // 4. Deadline feasibility (0-1)
      const dailyCapacity = workload.remainingCapacityHours / 5;
      const feasibleHoursBeforeDue = dailyCapacity * Math.min(daysLeft, 10);
      const feasibilityScore =
        emp.availability === 'on_leave'
          ? 0.1
          : feasibleHoursBeforeDue >= neededHours
            ? 1
            : Math.max(0.2, feasibleHoursBeforeDue / Math.max(1, neededHours));

      const rawScore =
        skillScore * weights.skillMatch +
        capacityScore * weights.availableCapacity +
        expScore * weights.experience +
        feasibilityScore * weights.deadlineFeasibility;

      const matchScore = Math.round(rawScore * 100);
      const concerns: string[] = [];

      if (emp.availability === 'on_leave') {
        concerns.push('Currently on planned leave');
      }
      if (workload.utilizationPct >= 90) {
        concerns.push(`High workload (${workload.utilizationPct}% utilized)`);
      }
      if (workload.remainingCapacityHours < neededHours) {
        concerns.push(`Only ${workload.remainingCapacityHours}h free vs ${neededHours}h needed`);
      }
      if (normalizedRequired.length > 0 && matchedSkills.length === 0) {
        concerns.push('No direct tag/skill match');
      }

      const explanationParts: string[] = [];
      if (matchedSkills.length > 0) {
        explanationParts.push(`Matches ${matchedSkills.join(', ')}`);
      }
      explanationParts.push(`${workload.remainingCapacityHours}h capacity free (${workload.utilizationPct}% utilized)`);
      explanationParts.push(`${emp.experienceYears}y exp`);

      return {
        employee: emp,
        matchScore,
        matchedSkills,
        availableCapacityHours: workload.remainingCapacityHours,
        utilizationPct: workload.utilizationPct,
        explanation: explanationParts.join(' • '),
        concerns,
      };
    });

  return results.sort((a, b) => b.matchScore - a.matchScore);
}
