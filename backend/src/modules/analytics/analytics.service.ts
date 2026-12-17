import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor } from '../../common/types/domain.types';

@Injectable()
export class AnalyticsService {
  constructor(private readonly db: DatabaseService) {}

  async getOverview(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      // Exclude parent tasks that have child subtasks to prevent double-counting
      const res = await client.query<{
        total_countable: string;
        completed_count: string;
        on_time_completed_count: string;
        blocked_count: string;
        overdue_count: string;
        blocked_or_overdue_distinct: string;
        in_review_count: string;
      }>(
        `WITH countable AS (
           SELECT t.*
           FROM tasks t
           WHERE t.organization_id = $1
             AND t.is_archived = false
             AND t.status <> 'cancelled'
             AND NOT EXISTS (
               SELECT 1 FROM tasks child WHERE child.parent_task_id = t.id AND child.is_archived = false
             )
         )
         SELECT
           COUNT(*)::text AS total_countable,
           COUNT(*) FILTER (WHERE status = 'completed')::text AS completed_count,
           COUNT(*) FILTER (WHERE status = 'completed' AND completed_at::date <= due_date)::text AS on_time_completed_count,
           COUNT(*) FILTER (WHERE status = 'blocked')::text AS blocked_count,
           COUNT(*) FILTER (WHERE status <> 'completed' AND due_date < CURRENT_DATE)::text AS overdue_count,
           COUNT(*) FILTER (WHERE status = 'blocked' OR (status <> 'completed' AND due_date < CURRENT_DATE))::text AS blocked_or_overdue_distinct,
           COUNT(*) FILTER (WHERE status = 'in_review')::text AS in_review_count
         FROM countable`,
        [actor.organizationId],
      );

      const row = res.rows[0];
      const total = Number(row.total_countable);
      const completed = Number(row.completed_count);
      const onTime = Number(row.on_time_completed_count);

      return {
        totalCountableTasks: total,
        completedTasks: completed,
        completionRatePercent: total > 0 ? Math.round((completed / total) * 100) : 0,
        onTimeDeliveryRatePercent:
          completed > 0 ? Math.round((onTime / completed) * 100) : 0,
        blockedTasks: Number(row.blocked_count),
        overdueTasks: Number(row.overdue_count),
        attentionDistinctTasks: Number(row.blocked_or_overdue_distinct),
        pendingReviews: Number(row.in_review_count),
      };
    });
  }
}
