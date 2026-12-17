import { Task } from '@/types/domain';
import { isTaskDueToday, isTaskOverdue } from '@/features/analytics/analyticsEngine';

const PRIORITY_RANK: Record<Task['priority'], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export interface GroupedTasks {
  overdue: Task[];
  needsAttention: Task[];
  today: Task[];
  upcoming: Task[];
  awaitingReview: Task[];
  completed: Task[];
}

export function sortTasksByActionUrgency(tasks: Task[], refDate: Date = new Date()): Task[] {
  const statusWeight = (t: Task): number => {
    if (t.status === 'blocked' || t.status === 'rework_required') return 0;
    if (isTaskOverdue(t, refDate)) return 1;
    if (t.status === 'in_progress') return 2;
    if (t.status === 'todo' || t.status === 'draft') return 3;
    if (t.status === 'in_review') return 4;
    return 5; // completed / cancelled always last
  };

  return [...tasks].sort((a, b) => {
    const sw = statusWeight(a) - statusWeight(b);
    if (sw !== 0) return sw;
    const dueCmp = a.dueDate.localeCompare(b.dueDate);
    if (dueCmp !== 0) return dueCmp;
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  });
}

export function groupTasksByActionability(tasks: Task[], refDate: Date = new Date()): GroupedTasks {
  const sorted = sortTasksByActionUrgency(tasks, refDate);
  const overdue: Task[] = [];
  const needsAttention: Task[] = [];
  const today: Task[] = [];
  const upcoming: Task[] = [];
  const awaitingReview: Task[] = [];
  const completed: Task[] = [];

  for (const t of sorted) {
    if (t.status === 'completed' || t.status === 'cancelled') {
      completed.push(t);
    } else if (t.status === 'in_review') {
      awaitingReview.push(t);
    } else if (t.status === 'blocked' || t.status === 'rework_required') {
      needsAttention.push(t);
    } else if (isTaskOverdue(t, refDate)) {
      overdue.push(t);
    } else if (isTaskDueToday(t)) {
      today.push(t);
    } else {
      upcoming.push(t);
    }
  }

  return { overdue, needsAttention, today, upcoming, awaitingReview, completed };
}
