import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor } from '../../common/types/domain.types';

@Injectable()
export class WorkloadService {
  constructor(private readonly db: DatabaseService) {}

  async getEmployeeWorkloads(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{
        id: string;
        name: string;
        role: string;
        weekly_capacity_minutes: number;
        planned_leave_minutes: number;
        allocated_remaining_minutes: string;
        active_task_count: string;
      }>(
        `SELECT p.id, p.name, p.role,
                p.weekly_capacity_minutes, p.planned_leave_minutes,
                COALESCE(SUM(
                  CASE WHEN t.id IS NOT NULL AND t.status NOT IN ('completed', 'cancelled') AND t.is_archived = false
                       THEN GREATEST(0, ROUND(COALESCE(t.estimated_minutes, 240) * (100 - t.progress_percent) / 100.0))
                       ELSE 0 END
                ), 0)::text AS allocated_remaining_minutes,
                COUNT(t.id) FILTER (WHERE t.status NOT IN ('completed', 'cancelled') AND t.is_archived = false)::text AS active_task_count
         FROM profiles p
         LEFT JOIN tasks t ON t.assignee_id = p.id AND t.organization_id = p.organization_id
         WHERE p.organization_id = $1 AND p.is_active = true
         GROUP BY p.id
         ORDER BY p.name`,
        [actor.organizationId],
      );

      return res.rows.map((r) => {
        const availableMinutes = Math.max(
          0,
          r.weekly_capacity_minutes - r.planned_leave_minutes,
        );
        const allocatedMinutes = Number(r.allocated_remaining_minutes);
        const utilizationPercent =
          availableMinutes > 0
            ? Math.round((allocatedMinutes / availableMinutes) * 100)
            : 100;
        return {
          employeeId: r.id,
          name: r.name,
          role: r.role,
          availableMinutes,
          allocatedRemainingMinutes: allocatedMinutes,
          remainingCapacityMinutes: Math.max(0, availableMinutes - allocatedMinutes),
          utilizationPercent,
          isOverallocated: utilizationPercent > 100,
          activeTaskCount: Number(r.active_task_count),
        };
      });
    });
  }

  async simulateAssignment(
    actor: AuthenticatedActor,
    employeeId: string,
    additionalMinutes: number,
  ) {
    const workloads = await this.getEmployeeWorkloads(actor);
    const target = workloads.find((w) => w.employeeId === employeeId);
    if (!target) {
      return { found: false };
    }
    const projectedAllocated = target.allocatedRemainingMinutes + additionalMinutes;
    const projectedUtilization =
      target.availableMinutes > 0
        ? Math.round((projectedAllocated / target.availableMinutes) * 100)
        : 100;

    return {
      found: true,
      employeeId,
      currentUtilizationPercent: target.utilizationPercent,
      projectedUtilizationPercent: projectedUtilization,
      wouldExceedCapacity: projectedUtilization > 100,
    };
  }
}
