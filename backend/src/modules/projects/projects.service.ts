import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT p.id, p.code, p.name, p.description, p.status, p.owner_id,
                p.start_date, p.target_end_date,
                COALESCE(ARRAY(SELECT pt.team_id FROM project_teams pt WHERE pt.project_id = p.id), '{}') AS team_ids,
                COALESCE(
                  (SELECT json_agg(json_build_object(
                    'id', m.id, 'title', m.title, 'dueDate', m.due_date,
                    'completed', m.completed, 'ownerId', m.owner_id
                  ) ORDER BY m.due_date)
                  FROM milestones m WHERE m.project_id = p.id),
                  '[]'::json
                ) AS milestones
         FROM projects p
         WHERE p.organization_id = $1
         ORDER BY p.target_end_date ASC`,
        [actor.organizationId],
      );
      return res.rows;
    });
  }

  async createProject(
    actor: AuthenticatedActor,
    dto: {
      code: string;
      name: string;
      description?: string;
      startDate?: string;
      targetEndDate?: string;
      teamIds?: string[];
    },
  ) {
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Only CTO or Managers can create projects.');
    }

    const code = dto.code.trim().toUpperCase();
    const today = new Date().toISOString().slice(0, 10);
    const defaultTarget = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

    return this.db.withActorTransaction(actor, async (client) => {
      const dup = await client.query<{ id: string }>(
        `SELECT id FROM projects WHERE organization_id = $1 AND upper(code) = $2 LIMIT 1`,
        [actor.organizationId, code],
      );
      if ((dup.rowCount ?? 0) > 0) {
        throw new ConflictException(`Project code ${code} already exists.`);
      }

      const ins = await client.query<{ id: string; code: string; name: string }>(
        `INSERT INTO projects (
           organization_id, code, name, description, status, owner_id, start_date, target_end_date
         ) VALUES ($1, $2, $3, $4, 'active', $5, $6::date, $7::date)
         RETURNING id, code, name`,
        [
          actor.organizationId,
          code,
          dto.name.trim(),
          dto.description?.trim() ?? '',
          actor.profileId,
          dto.startDate ?? today,
          dto.targetEndDate ?? defaultTarget,
        ],
      );
      const project = ins.rows[0];

      if (dto.teamIds?.length) {
        for (const teamId of dto.teamIds) {
          await client.query(
            `INSERT INTO project_teams (project_id, team_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [project.id, teamId],
          );
        }
      }

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'PROJECT_CREATED',
        entityType: 'project',
        entityId: project.id,
        metadata: { code: project.code, name: project.name },
      });

      return project;
    });
  }

  async listStrategicApprovals(actor: AuthenticatedActor) {
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Only CTO or Managers can view strategic approvals.');
    }
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT id, project_id, requested_by_id, decided_by_id, title, description,
                impact, status, created_at, decided_at
         FROM strategic_approvals
         WHERE organization_id = $1
         ORDER BY created_at DESC`,
        [actor.organizationId],
      );
      return res.rows;
    });
  }

  async decideStrategicApproval(
    actor: AuthenticatedActor,
    approvalId: string,
    decision: 'approved' | 'rejected',
  ) {
    if (actor.role !== 'cto') {
      throw new ForbiddenException('Only the CTO can decide strategic approvals.');
    }
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `UPDATE strategic_approvals
         SET status = $1, decided_by_id = $2, decided_at = now()
         WHERE id = $3 AND organization_id = $4 AND status = 'pending'
         RETURNING id, status, decided_at`,
        [decision, actor.profileId, approvalId, actor.organizationId],
      );
      if (res.rowCount === 0) {
        throw new NotFoundException('Pending strategic approval not found.');
      }
      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: `STRATEGIC_APPROVAL_${decision.toUpperCase()}`,
        entityType: 'strategic_approval',
        entityId: approvalId,
      });
      return res.rows[0];
    });
  }
}
