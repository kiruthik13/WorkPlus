import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AddTeamMembersDto,
  CreateTeamDto,
  TransferEmployeeDto,
} from './dto/team.dto';

@Injectable()
export class TeamsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT t.id, t.code, t.name, t.description, t.department, t.manager_id, t.lead_id, t.color,
                COALESCE(ARRAY(
                  SELECT tm.employee_id FROM team_memberships tm
                  WHERE tm.team_id = t.id AND tm.left_at IS NULL
                ), '{}') AS member_ids
         FROM teams t
         WHERE t.organization_id = $1
         ORDER BY t.name`,
        [actor.organizationId],
      );
      return res.rows;
    });
  }

  async createTeam(actor: AuthenticatedActor, dto: CreateTeamDto) {
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Only CTO or Managers can create teams.');
    }
    if (actor.role === 'manager' && dto.managerId !== actor.profileId) {
      throw new ForbiddenException(
        'Managers can only create teams under their own reporting hierarchy.',
      );
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const leadRes = await client.query<{ role: string; manager_id: string | null; is_active: boolean }>(
        `SELECT role, manager_id, is_active FROM profiles WHERE id = $1 AND organization_id = $2`,
        [dto.leadId, actor.organizationId],
      );
      const lead = leadRes.rows[0];
      if (!lead || !lead.is_active || lead.role !== 'team_lead') {
        throw new BadRequestException('Selected Team Lead must be an active team_lead.');
      }

      let teamId: string;
      try {
        const teamRes = await client.query<{ id: string }>(
          `INSERT INTO teams (organization_id, code, name, description, department, manager_id, lead_id, color)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          [
            actor.organizationId,
            dto.code.trim().toUpperCase(),
            dto.name.trim(),
            dto.description?.trim() ?? '',
            dto.department.trim(),
            dto.managerId,
            dto.leadId,
            dto.color ?? '#4F46E5',
          ],
        );
        teamId = teamRes.rows[0].id;
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === '23505') {
          throw new ConflictException(`Team code ${dto.code.trim().toUpperCase()} already exists.`);
        }
        throw err;
      }

      // Ensure Team Lead reports to team manager
      await client.query(
        `UPDATE profiles SET manager_id = $1 WHERE id = $2 AND organization_id = $3`,
        [dto.managerId, dto.leadId, actor.organizationId],
      );

      if (dto.memberIds?.length) {
        await this.attachMembersInTx(
          client,
          actor,
          teamId,
          dto.managerId,
          dto.leadId,
          dto.memberIds,
        );
      }

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'TEAM_CREATED',
        entityType: 'team',
        entityId: teamId,
        metadata: { name: dto.name, leadId: dto.leadId, memberCount: dto.memberIds?.length ?? 0 },
      });

      return { id: teamId, name: dto.name, code: dto.code.trim().toUpperCase() };
    });
  }

  async addMembers(
    actor: AuthenticatedActor,
    teamId: string,
    dto: AddTeamMembersDto,
  ) {
    return this.db.withActorTransaction(actor, async (client) => {
      const team = await this.assertTeamManagementAccess(client, actor, teamId);
      await this.attachMembersInTx(
        client,
        actor,
        teamId,
        team.manager_id,
        team.lead_id,
        dto.employeeIds,
      );
      return { teamId, addedCount: dto.employeeIds.length };
    });
  }

  async removeMember(
    actor: AuthenticatedActor,
    teamId: string,
    employeeId: string,
  ) {
    return this.db.withActorTransaction(actor, async (client) => {
      const team = await this.assertTeamManagementAccess(client, actor, teamId);
      if (team.lead_id === employeeId) {
        throw new BadRequestException(
          'Team Lead cannot be removed through ordinary member removal.',
        );
      }
      const res = await client.query(
        `UPDATE team_memberships
         SET left_at = now()
         WHERE team_id = $1 AND employee_id = $2 AND left_at IS NULL`,
        [teamId, employeeId],
      );
      if (res.rowCount === 0) {
        throw new NotFoundException('Active team membership not found.');
      }
      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'TEAM_MEMBER_REMOVED',
        entityType: 'team',
        entityId: teamId,
        metadata: { employeeId },
      });
      return { removed: true, teamId, employeeId };
    });
  }

  async transferEmployee(
    actor: AuthenticatedActor,
    dto: TransferEmployeeDto,
  ) {
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Only CTO or Managers can transfer employees.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const destTeam = await this.assertTeamManagementAccess(
        client,
        actor,
        dto.toTeamId,
      );

      const empRes = await client.query<{
        id: string;
        role: string;
        is_active: boolean;
        current_team_id: string | null;
      }>(
        `SELECT p.id, p.role, p.is_active,
                (SELECT tm.team_id FROM team_memberships tm WHERE tm.employee_id = p.id AND tm.left_at IS NULL LIMIT 1) AS current_team_id
         FROM profiles p
         WHERE p.id = $1 AND p.organization_id = $2`,
        [dto.employeeId, actor.organizationId],
      );
      const emp = empRes.rows[0];
      if (!emp || !emp.is_active) {
        throw new NotFoundException('Target employee not found or inactive.');
      }
      if (emp.role !== 'member') {
        throw new BadRequestException(
          'Team Leads and Managers cannot be transferred through ordinary member transfer.',
        );
      }

      if (emp.current_team_id) {
        await this.assertTeamManagementAccess(client, actor, emp.current_team_id);
        // Check unresolved active responsibilities on source team
        const unresolved = await client.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM tasks
           WHERE organization_id = $1 AND assignee_id = $2 AND team_id = $3
             AND status NOT IN ('completed', 'cancelled') AND is_archived = false`,
          [actor.organizationId, dto.employeeId, emp.current_team_id],
        );
        if (Number(unresolved.rows[0].count) > 0 && !dto.handoverSummary) {
          throw new BadRequestException(
            'Employee has active tasks in source team. Provide a handoverSummary or reassign tasks first.',
          );
        }

        await client.query(
          `UPDATE team_memberships SET left_at = now()
           WHERE employee_id = $1 AND team_id = $2 AND left_at IS NULL`,
          [dto.employeeId, emp.current_team_id],
        );
      }

      await client.query(
        `INSERT INTO team_memberships (organization_id, team_id, employee_id)
         VALUES ($1, $2, $3)`,
        [actor.organizationId, dto.toTeamId, dto.employeeId],
      );

      // Update direct reporting manager to destination team's lead
      await client.query(
        `UPDATE profiles SET manager_id = $1 WHERE id = $2 AND organization_id = $3`,
        [destTeam.lead_id, dto.employeeId, actor.organizationId],
      );

      await client.query(
        `INSERT INTO team_transfer_history (
           organization_id, employee_id, from_team_id, to_team_id, transferred_by, reason, handover_summary
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          actor.organizationId,
          dto.employeeId,
          emp.current_team_id,
          dto.toTeamId,
          actor.profileId,
          dto.reason.trim(),
          dto.handoverSummary ?? null,
        ],
      );

      await this.notifications.createInTransaction(client, {
        organizationId: actor.organizationId,
        recipientId: dto.employeeId,
        actorId: actor.profileId,
        category: 'assignment',
        title: 'Team Assignment Updated',
        message: `You have been assigned to ${destTeam.name}.`,
        relatedTeamId: dto.toTeamId,
      });

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'EMPLOYEE_TRANSFERRED',
        entityType: 'profile',
        entityId: dto.employeeId,
        metadata: {
          fromTeamId: emp.current_team_id,
          toTeamId: dto.toTeamId,
          reason: dto.reason,
        },
      });

      return {
        employeeId: dto.employeeId,
        fromTeamId: emp.current_team_id,
        toTeamId: dto.toTeamId,
      };
    });
  }

  private async assertTeamManagementAccess(
    client: PoolClient,
    actor: AuthenticatedActor,
    teamId: string,
  ) {
    const res = await client.query<{
      id: string;
      name: string;
      manager_id: string;
      lead_id: string;
    }>(
      `SELECT id, name, manager_id, lead_id FROM teams WHERE id = $1 AND organization_id = $2`,
      [teamId, actor.organizationId],
    );
    const team = res.rows[0];
    if (!team) {
      throw new NotFoundException('Team not found.');
    }
    if (actor.role === 'manager' && team.manager_id !== actor.profileId) {
      throw new ForbiddenException(
        'Managers cannot modify teams outside their own reporting hierarchy.',
      );
    }
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Insufficient permissions to manage team membership.');
    }
    return team;
  }

  private async attachMembersInTx(
    client: PoolClient,
    actor: AuthenticatedActor,
    teamId: string,
    _teamManagerId: string,
    teamLeadId: string,
    employeeIds: string[],
  ) {
    for (const empId of employeeIds) {
      const empRes = await client.query<{
        id: string;
        role: string;
        is_active: boolean;
        current_team_id: string | null;
      }>(
        `SELECT p.id, p.role, p.is_active,
                (SELECT tm.team_id FROM team_memberships tm WHERE tm.employee_id = p.id AND tm.left_at IS NULL LIMIT 1) AS current_team_id
         FROM profiles p
         WHERE p.id = $1 AND p.organization_id = $2`,
        [empId, actor.organizationId],
      );
      const emp = empRes.rows[0];
      if (!emp || !emp.is_active || emp.role !== 'member') {
        throw new BadRequestException(
          `Employee ${empId} is not an active member eligible for team membership.`,
        );
      }
      if (emp.current_team_id && emp.current_team_id !== teamId) {
        await this.assertTeamManagementAccess(client, actor, emp.current_team_id);
        await client.query(
          `UPDATE team_memberships SET left_at = now() WHERE employee_id = $1 AND left_at IS NULL`,
          [empId],
        );
      }
      if (emp.current_team_id !== teamId) {
        await client.query(
          `INSERT INTO team_memberships (organization_id, team_id, employee_id) VALUES ($1, $2, $3)`,
          [actor.organizationId, teamId, empId],
        );
        await client.query(
          `UPDATE profiles SET manager_id = $1 WHERE id = $2 AND organization_id = $3`,
          [teamLeadId, empId, actor.organizationId],
        );
      }
    }
  }
}
