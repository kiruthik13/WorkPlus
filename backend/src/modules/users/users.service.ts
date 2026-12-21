import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor, ROLE_RANK, Role } from '../../common/types/domain.types';
import { AuditService } from '../audit/audit.service';
import {
  DeactivateEmployeeDto,
  ChangeEmailDto,
  ProvisionEmployeeDto,
  RoleChangeDto,
  UpdateEmployeeDto,
} from './dto/users.dto';

@Injectable()
export class UsersService {
  private readonly adminSupabase: SupabaseClient | null;

  constructor(
    private readonly db: DatabaseService,
    private readonly configService: ConfigService,
    private readonly audit: AuditService,
  ) {
    const url = this.configService.get<string>('supabaseUrl');
    const serviceKey = this.configService.get<string>('supabaseServiceRoleKey');
    this.adminSupabase =
      url && serviceKey
        ? createClient(url, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
  }

  private ensureAdminAuth(): SupabaseClient {
    if (!this.adminSupabase) {
      throw new ServiceUnavailableException(
        'Supabase Admin Auth client is not configured.',
      );
    }
    return this.adminSupabase;
  }

  async listAuthorized(actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT p.id, p.employee_code, p.name, p.email, p.email_change_count, p.role, p.title, p.avatar_color,
                p.manager_id, p.weekly_capacity_minutes, p.planned_leave_minutes,
                p.availability, p.experience_years, p.joined_at, p.is_active,
                p.deactivated_reason, p.deactivated_at,
                COALESCE(
                  (SELECT tm.team_id FROM team_memberships tm WHERE tm.employee_id = p.id AND tm.left_at IS NULL LIMIT 1),
                  (SELECT t.id FROM teams t WHERE t.lead_id = p.id LIMIT 1)
                ) AS team_id,
                COALESCE(ARRAY(SELECT es.skill FROM employee_skills es WHERE es.employee_id = p.id ORDER BY es.skill), '{}') AS skills
         FROM profiles p
         WHERE p.organization_id = $1
         ORDER BY p.role, p.name`,
        [actor.organizationId],
      );
      return res.rows;
    });
  }

  async getById(actor: AuthenticatedActor, id: string) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT p.id, p.employee_code, p.name, p.email, p.email_change_count, p.role, p.title, p.avatar_color,
                p.manager_id, p.weekly_capacity_minutes, p.planned_leave_minutes,
                p.availability, p.experience_years, p.joined_at, p.is_active,
                p.deactivated_reason, p.deactivated_at, p.last_login_at,
                COALESCE(
                  (SELECT tm.team_id FROM team_memberships tm WHERE tm.employee_id = p.id AND tm.left_at IS NULL LIMIT 1),
                  (SELECT t.id FROM teams t WHERE t.lead_id = p.id LIMIT 1)
                ) AS team_id,
                COALESCE(ARRAY(SELECT es.skill FROM employee_skills es WHERE es.employee_id = p.id ORDER BY es.skill), '{}') AS skills
         FROM profiles p
         WHERE p.id = $1 AND p.organization_id = $2`,
        [id, actor.organizationId],
      );
      if (res.rowCount === 0) {
        throw new NotFoundException('Employee not found or not accessible.');
      }
      return res.rows[0];
    });
  }

  async getEmployeeActivity(actor: AuthenticatedActor, targetId: string) {
    const isSelf = actor.profileId === targetId;
    return this.db.withActorTransaction(actor, async (client) => {
      const targetRes = await client.query<{
        id: string;
        name: string;
        role: string;
        weekly_capacity_minutes: number;
        last_login_at: string | null;
      }>(
        `SELECT id, name, role, weekly_capacity_minutes, last_login_at
         FROM profiles
         WHERE id = $1 AND organization_id = $2`,
        [targetId, actor.organizationId],
      );
      const target = targetRes.rows[0];
      if (!target) {
        throw new NotFoundException('Employee not found or not accessible.');
      }

      if (!isSelf && actor.role === 'member') {
        throw new ForbiddenException('You can only view your own activity.');
      }

      if (!isSelf && actor.role === 'team_lead') {
        const teamCheck = await client.query<{ id: string }>(
          `SELECT tm.employee_id AS id
           FROM team_memberships tm
           JOIN teams t ON t.id = tm.team_id
           WHERE tm.employee_id = $1
             AND tm.left_at IS NULL
             AND t.lead_id = $2
             AND t.organization_id = $3
           LIMIT 1`,
          [targetId, actor.profileId, actor.organizationId],
        );
        if (teamCheck.rowCount === 0) {
          throw new ForbiddenException('Team Leads can only view activity for their own team members.');
        }
      }

      const weekRes = await client.query<{ week_start: string; week_logged_minutes: number }>(
        `SELECT date_trunc('week', now())::text AS week_start,
                COALESCE(SUM(logged_minutes), 0)::integer AS week_logged_minutes
         FROM work_logs
         WHERE organization_id = $1
           AND employee_id = $2
           AND logged_at >= date_trunc('week', now())`,
        [actor.organizationId, targetId],
      );

      const activeRes = await client.query<{
        id: string;
        task_id: string;
        status: 'active' | 'paused';
        started_at: string;
        accumulated_seconds: number;
        task_code: string;
        task_title: string;
      }>(
        `SELECT ws.id, ws.task_id, ws.status, ws.started_at, ws.accumulated_seconds,
                t.task_code, t.title AS task_title
         FROM work_sessions ws
         JOIN tasks t ON t.id = ws.task_id
         WHERE ws.organization_id = $1
           AND ws.employee_id = $2
           AND ws.status IN ('active', 'paused')
         ORDER BY ws.started_at DESC
         LIMIT 1`,
        [actor.organizationId, targetId],
      );

      const logsRes = await client.query<{
        id: string;
        task_id: string;
        logged_minutes: number;
        note: string;
        logged_at: string;
        task_code: string;
        task_title: string;
      }>(
        `SELECT wl.id, wl.task_id, wl.logged_minutes, wl.note, wl.logged_at,
                t.task_code, t.title AS task_title
         FROM work_logs wl
         JOIN tasks t ON t.id = wl.task_id
         WHERE wl.organization_id = $1
           AND wl.employee_id = $2
         ORDER BY wl.logged_at DESC
         LIMIT 12`,
        [actor.organizationId, targetId],
      );

      const loginsRes = await client.query<{ id: string; created_at: string }>(
        `SELECT id, created_at
         FROM audit_logs
         WHERE organization_id = $1
           AND actor_id = $2
           AND action = 'USER_LOGIN'
         ORDER BY created_at DESC
         LIMIT 8`,
        [actor.organizationId, targetId],
      );

      const lastWorkedAt =
        activeRes.rows[0]?.status === 'active'
          ? new Date().toISOString()
          : logsRes.rows[0]?.logged_at ?? activeRes.rows[0]?.started_at ?? null;

      return {
        employeeId: target.id,
        lastLoginAt: target.last_login_at,
        weeklyCapacityHours: Number((Number(target.weekly_capacity_minutes ?? 2400) / 60).toFixed(2)),
        weekStartIso: weekRes.rows[0]?.week_start ?? new Date().toISOString(),
        loggedThisWeekMinutes: Number(weekRes.rows[0]?.week_logged_minutes ?? 0),
        lastWorkedAt,
        activeSession: activeRes.rows[0]
          ? {
              id: activeRes.rows[0].id,
              taskId: activeRes.rows[0].task_id,
              taskCode: activeRes.rows[0].task_code,
              taskTitle: activeRes.rows[0].task_title,
              status: activeRes.rows[0].status,
              startedAt: activeRes.rows[0].started_at,
              accumulatedSeconds: Number(activeRes.rows[0].accumulated_seconds ?? 0),
            }
          : null,
        recentLogs: logsRes.rows.map((l) => ({
          id: l.id,
          taskId: l.task_id,
          taskCode: l.task_code,
          taskTitle: l.task_title,
          loggedMinutes: Number(l.logged_minutes ?? 0),
          note: l.note ?? '',
          loggedAt: l.logged_at,
        })),
        recentLogins: loginsRes.rows.map((r) => ({
          id: r.id,
          createdAt: r.created_at,
        })),
      };
    });
  }

  async provisionEmployee(actor: AuthenticatedActor, dto: ProvisionEmployeeDto) {
    if (actor.role !== 'cto' && actor.role !== 'manager' && actor.role !== 'team_lead') {
      throw new ForbiddenException('Only CTO, Managers, or Team Leads can provision employees.');
    }
    if (actor.role === 'cto' && dto.role !== 'manager') {
      throw new ForbiddenException(
        'CTO can only provision Manager accounts; delegate Team Lead and Member onboarding to Managers.',
      );
    }
    if (actor.role === 'manager' && dto.role !== 'team_lead' && dto.role !== 'member') {
      throw new ForbiddenException(
        'Managers can only provision Team Lead or Team Member accounts.',
      );
    }
    if (actor.role === 'team_lead' && dto.role !== 'member') {
      throw new ForbiddenException(
        'Team Leads can only provision Team Member accounts for their own team.',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const code = dto.employeeCode.trim();
    if (!/^[0-9]{8}$/.test(code)) {
      throw new BadRequestException('Work ID must contain exactly 8 digits.');
    }

    if (process.env.NODE_ENV === 'production' && !dto.initialPassword) {
      throw new BadRequestException(
        'Explicit initialPassword is required in production environments.',
      );
    }

    const adminAuth = this.ensureAdminAuth();

    // Check existing profile for idempotency or conflict
    const existing = await this.db.withActorTransaction(actor, async (client) => {
      const q = await client.query<{
        id: string;
        email: string;
        employee_code: string;
        auth_user_id: string | null;
      }>(
        `SELECT id, email, employee_code, auth_user_id
         FROM profiles
         WHERE organization_id = $1 AND (lower(email) = $2 OR upper(employee_code) = $3)
         LIMIT 1`,
        [actor.organizationId, email, code],
      );
      return q.rows[0] ?? null;
    });

    if (existing && existing.auth_user_id) {
      throw new ConflictException(
        'An employee with this email or employeeCode is already provisioned.',
      );
    }

    // Create or reuse Supabase Auth user (never delete existing Auth user on retry/failure)
    const { data: listed } = await adminAuth.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    let authUser = listed?.users?.find(
      (u) => String(u.email).toLowerCase() === email,
    );

    if (!authUser) {
      const password = dto.initialPassword ?? code;
      const { data: created, error: createErr } =
        await adminAuth.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { name: dto.name.trim(), workpulse_role: dto.role },
        });
      if (createErr || !created.user) {
        throw new ServiceUnavailableException(
          `Supabase Auth provisioning failed: ${createErr?.message ?? 'unknown error'}`,
        );
      }
      authUser = created.user;
    }

    // Transactionally insert or reconcile profile, skills, team membership, and audit log
    return this.db.withActorTransaction(actor, async (client) => {
      let effectiveTeamId = dto.teamId;
      if (actor.role === 'team_lead') {
        const ledRes = await client.query<{ id: string }>(
          `SELECT id FROM teams WHERE organization_id = $1 AND lead_id = $2 LIMIT 1`,
          [actor.organizationId, actor.profileId],
        );
        const ledTeamId = ledRes.rows[0]?.id ?? actor.teamId ?? undefined;
        if (!ledTeamId) {
          throw new ForbiddenException(
            'Team Leads must lead an active team before adding members.',
          );
        }
        if (dto.teamId && dto.teamId !== ledTeamId) {
          throw new ForbiddenException(
            'Team Leads can only provision members into the team they lead.',
          );
        }
        effectiveTeamId = ledTeamId;
      }

      let teamLeadId: string | null = null;
      if (effectiveTeamId) {
        const teamRes = await client.query<{ manager_id: string; lead_id: string | null }>(
          `SELECT manager_id, lead_id FROM teams WHERE id = $1 AND organization_id = $2`,
          [effectiveTeamId, actor.organizationId],
        );
        const team = teamRes.rows[0];
        if (!team) {
          throw new BadRequestException('Selected team does not exist.');
        }
        if (actor.role === 'manager' && team.manager_id !== actor.profileId) {
          throw new ForbiddenException(
            'Managers cannot provision employees into unrelated teams.',
          );
        }
        if (actor.role === 'team_lead' && team.lead_id !== actor.profileId) {
          throw new ForbiddenException(
            'Team Leads can only provision members into the team they lead.',
          );
        }
        teamLeadId = team.lead_id;
      }

      let effectiveManagerId: string | null = dto.managerId ?? null;
      if (actor.role === 'cto') {
        if (dto.managerId && dto.managerId !== actor.profileId) {
          throw new ForbiddenException('Managers provisioned by CTO must report to the CTO.');
        }
        effectiveManagerId = actor.profileId;
      } else if (actor.role === 'team_lead') {
        if (dto.managerId && dto.managerId !== actor.profileId) {
          throw new ForbiddenException(
            'Team Members provisioned by a Team Lead must report to that Team Lead.',
          );
        }
        effectiveManagerId = actor.profileId;
      } else if (actor.role === 'manager') {
        if (dto.role === 'team_lead') {
          if (dto.managerId && dto.managerId !== actor.profileId) {
            throw new ForbiddenException(
              'Team Leads provisioned by a Manager must report to that Manager.',
            );
          }
          effectiveManagerId = actor.profileId;
        } else {
          if (dto.managerId) {
            const mgrRes = await client.query<{
              role: Role;
              is_active: boolean;
              manager_id: string | null;
            }>(
              `SELECT role, is_active, manager_id FROM profiles WHERE id = $1 AND organization_id = $2`,
              [dto.managerId, actor.organizationId],
            );
            const mgr = mgrRes.rows[0];
            if (!mgr || !mgr.is_active || ROLE_RANK[mgr.role] <= ROLE_RANK[dto.role]) {
              throw new BadRequestException(
                'Reporting superior must be an active employee with higher rank.',
              );
            }
            if (dto.managerId !== actor.profileId && mgr.manager_id !== actor.profileId) {
              throw new ForbiddenException(
                'Managers cannot assign reporting lines outside their own hierarchy.',
              );
            }
            effectiveManagerId = dto.managerId;
          } else {
            effectiveManagerId = teamLeadId ?? actor.profileId;
          }
        }
      }

      let profileId: string;
      if (existing) {
        // Reconcile partially provisioned profile
        const upd = await client.query<{ id: string }>(
          `UPDATE profiles SET auth_user_id = $1 WHERE id = $2 RETURNING id`,
          [authUser!.id, existing.id],
        );
        profileId = upd.rows[0].id;
      } else {
        try {
          const ins = await client.query<{ id: string }>(
            `INSERT INTO profiles (
               auth_user_id, organization_id, employee_code, name, email, role, title,
               manager_id, weekly_capacity_minutes, experience_years, is_active
             ) VALUES ($1, $2, $3, $4, $5, $6::workpulse_role, $7, $8, $9, $10, true)
             RETURNING id`,
            [
              authUser!.id,
              actor.organizationId,
              code,
              dto.name.trim(),
              email,
              dto.role,
              dto.title.trim(),
              effectiveManagerId,
              dto.weeklyCapacityMinutes ?? 2400,
              dto.experienceYears ?? 1.0,
            ],
          );
          profileId = ins.rows[0].id;
        } catch (err: unknown) {
          const pgCode = (err as { code?: string })?.code;
          if (pgCode === '23505') {
            throw new ConflictException(
              'An employee with this email or Work ID is already provisioned.',
            );
          }
          throw err;
        }
      }

      if (dto.skills?.length) {
        for (const skill of dto.skills) {
          const clean = skill.trim();
          if (!clean) continue;
          await client.query(
            `INSERT INTO employee_skills (organization_id, employee_id, skill)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [actor.organizationId, profileId, clean],
          );
        }
      }

      if (effectiveTeamId && dto.role === 'member') {
        await client.query(
          `INSERT INTO team_memberships (organization_id, team_id, employee_id)
           VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [actor.organizationId, effectiveTeamId, profileId],
        );
      }

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: existing ? 'EMPLOYEE_PROVISION_RECONCILED' : 'EMPLOYEE_PROVISIONED',
        entityType: 'profile',
        entityId: profileId,
        metadata: { employeeCode: code, email, role: dto.role, teamId: effectiveTeamId ?? null },
      });

      return {
        id: profileId,
        authUserId: authUser!.id,
        employeeCode: code,
        email,
        role: dto.role,
        isActive: true,
      };
    });
  }

  async updateEmployee(
    actor: AuthenticatedActor,
    targetId: string,
    dto: UpdateEmployeeDto,
  ) {
    const isSelf = actor.profileId === targetId;
    const isTeamLeadCapacityOnly =
      actor.role === 'team_lead' &&
      !isSelf &&
      dto.weeklyCapacityMinutes !== undefined &&
      dto.name === undefined &&
      dto.title === undefined &&
      dto.employeeCode === undefined &&
      dto.availability === undefined &&
      dto.plannedLeaveMinutes === undefined &&
      dto.skills === undefined;

    if (actor.role !== 'cto' && actor.role !== 'manager' && !isSelf && !isTeamLeadCapacityOnly) {
      throw new ForbiddenException('Not authorized to update this employee.');
    }

    if (dto.weeklyCapacityMinutes !== undefined && (dto.weeklyCapacityMinutes < 60 || dto.weeklyCapacityMinutes > 10080)) {
      throw new BadRequestException('Weekly capacity must be between 1 and 168 hours.');
    }

    if (
      isSelf &&
      actor.role !== 'cto' &&
      (dto.name !== undefined ||
        dto.title !== undefined ||
        dto.employeeCode !== undefined ||
        dto.weeklyCapacityMinutes !== undefined ||
        dto.plannedLeaveMinutes !== undefined)
    ) {
      throw new ForbiddenException(
        'Employees can only update their own availability and skills.',
      );
    }

    const nextCode = dto.employeeCode !== undefined ? dto.employeeCode.trim() : null;
    if (nextCode !== null && !/^[0-9]{8}$/.test(nextCode)) {
      throw new BadRequestException('Work ID must contain exactly 8 digits.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      if (actor.role === 'team_lead' && !isSelf) {
        const tlScope = await client.query<{ id: string }>(
          `SELECT tm.employee_id AS id
           FROM team_memberships tm
           JOIN teams t ON t.id = tm.team_id
           WHERE tm.employee_id = $1
             AND tm.left_at IS NULL
             AND t.lead_id = $2
             AND t.organization_id = $3
           LIMIT 1`,
          [targetId, actor.profileId, actor.organizationId],
        );
        if (tlScope.rowCount === 0) {
          throw new ForbiddenException(
            'Team Leads can only edit weekly capacity for their own team members.',
          );
        }
      }

      if (actor.role === 'manager' && !isSelf) {
        const scopeRes = await client.query<{ id: string }>(
          `SELECT p.id
           FROM profiles p
           LEFT JOIN team_memberships tm ON tm.employee_id = p.id AND tm.left_at IS NULL
           LEFT JOIN teams t ON t.id = tm.team_id
           WHERE p.id = $1
             AND p.organization_id = $2
             AND (
               p.manager_id = $3
               OR t.manager_id = $3
               OR p.manager_id IN (SELECT id FROM profiles WHERE manager_id = $3 AND organization_id = $2)
             )
           LIMIT 1`,
          [targetId, actor.organizationId, actor.profileId],
        );
        if (scopeRes.rowCount === 0) {
          throw new ForbiddenException(
            'Managers can only update employees within their own hierarchy.',
          );
        }
      }

      if (nextCode !== null) {
        const dup = await client.query<{ id: string }>(
          `SELECT id FROM profiles
           WHERE organization_id = $1 AND employee_code = $2 AND id <> $3
           LIMIT 1`,
          [actor.organizationId, nextCode, targetId],
        );
        if ((dup.rowCount ?? 0) > 0) {
          throw new ConflictException('Work ID is already assigned to another employee.');
        }
      }

      const res = await client.query(
        `UPDATE profiles
         SET name = COALESCE($1, name),
             title = COALESCE($2, title),
             availability = COALESCE($3::employee_availability, availability),
             weekly_capacity_minutes = COALESCE($4, weekly_capacity_minutes),
             planned_leave_minutes = COALESCE($5, planned_leave_minutes),
             employee_code = COALESCE($6, employee_code),
             updated_at = now()
         WHERE id = $7 AND organization_id = $8
         RETURNING id, employee_code, name, title, availability, weekly_capacity_minutes, planned_leave_minutes`,
        [
          dto.name?.trim() ?? null,
          dto.title?.trim() ?? null,
          dto.availability ?? null,
          dto.weeklyCapacityMinutes ?? null,
          dto.plannedLeaveMinutes ?? null,
          nextCode,
          targetId,
          actor.organizationId,
        ],
      );

      if (res.rowCount === 0) {
        throw new NotFoundException('Employee not found.');
      }

      if (dto.skills) {
        await client.query(`DELETE FROM employee_skills WHERE employee_id = $1`, [
          targetId,
        ]);
        for (const skill of dto.skills) {
          const clean = skill.trim();
          if (!clean) continue;
          await client.query(
            `INSERT INTO employee_skills (organization_id, employee_id, skill)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [actor.organizationId, targetId, clean],
          );
        }
      }

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'EMPLOYEE_UPDATED',
        entityType: 'profile',
        entityId: targetId,
        metadata: { ...dto },
      });

      return res.rows[0];
    });
  }

  async updateAvailability(
    actor: AuthenticatedActor,
    targetId: string,
    availability: string,
  ) {
    return this.updateEmployee(actor, targetId, { availability });
  }

  async previewRoleOrDeactivationImpact(
    actor: AuthenticatedActor,
    targetId: string,
  ) {
    if (actor.role !== 'cto' && actor.role !== 'manager') {
      throw new ForbiddenException('Insufficient permissions for impact preview.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const [tasksOwned, tasksAssigned, pendingReviews, directReports, ledTeams, activeSessions] =
        await Promise.all([
          client.query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM tasks WHERE owner_id = $1 AND status NOT IN ('completed','cancelled') AND is_archived = false`,
            [targetId],
          ),
          client.query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM tasks WHERE assignee_id = $1 AND status NOT IN ('completed','cancelled') AND is_archived = false`,
            [targetId],
          ),
          client.query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM tasks WHERE owner_id = $1 AND status = 'in_review' AND is_archived = false`,
            [targetId],
          ),
          client.query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM profiles WHERE manager_id = $1 AND is_active = true`,
            [targetId],
          ),
          client.query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM teams WHERE lead_id = $1 OR manager_id = $1`,
            [targetId],
          ),
          client.query<{ c: string }>(
            `SELECT COUNT(*)::text AS c FROM work_sessions WHERE employee_id = $1 AND status IN ('active','paused')`,
            [targetId],
          ),
        ]);

      return {
        employeeId: targetId,
        ownedActiveTasks: Number(tasksOwned.rows[0].c),
        assignedActiveTasks: Number(tasksAssigned.rows[0].c),
        pendingReviews: Number(pendingReviews.rows[0].c),
        directReports: Number(directReports.rows[0].c),
        ledOrManagedTeams: Number(ledTeams.rows[0].c),
        activeWorkSessions: Number(activeSessions.rows[0].c),
      };
    });
  }

  async changeRole(
    actor: AuthenticatedActor,
    targetId: string,
    dto: RoleChangeDto,
  ) {
    if (actor.role !== 'cto') {
      throw new ForbiddenException('Only the CTO can change employee roles.');
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const targetRes = await client.query<{ role: Role; is_active: boolean }>(
        `SELECT role, is_active FROM profiles WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [targetId, actor.organizationId],
      );
      const target = targetRes.rows[0];
      if (!target) throw new NotFoundException('Employee not found.');

      if (dto.newRole === 'cto' && target.role !== 'cto') {
        throw new ForbiddenException(
          'Cannot promote or create CTO accounts through role change.',
        );
      }

      if (target.role === 'cto' && dto.newRole !== 'cto') {
        const ctoCount = await client.query<{ c: string }>(
          `SELECT COUNT(*)::text AS c FROM profiles WHERE organization_id = $1 AND role = 'cto' AND is_active = true`,
          [actor.organizationId],
        );
        if (Number(ctoCount.rows[0].c) <= 1) {
          throw new BadRequestException('Cannot remove the last active CTO.');
        }
      }

      if (target.role === 'team_lead' && dto.newRole !== 'team_lead') {
        const led = await client.query<{ c: string }>(
          `SELECT COUNT(*)::text AS c FROM teams WHERE lead_id = $1`,
          [targetId],
        );
        if (Number(led.rows[0].c) > 0) {
          throw new BadRequestException(
            'Reassign Team Lead ownership before changing this employee role.',
          );
        }
      }

      const updated = await client.query(
        `UPDATE profiles
         SET role = $1::workpulse_role,
             manager_id = COALESCE($2, manager_id),
             updated_at = now()
         WHERE id = $3
         RETURNING id, role, manager_id`,
        [dto.newRole, dto.newManagerId ?? null, targetId],
      );

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'EMPLOYEE_ROLE_CHANGED',
        entityType: 'profile',
        entityId: targetId,
        metadata: {
          fromRole: target.role,
          toRole: dto.newRole,
          reason: dto.reason,
        },
      });

      return updated.rows[0];
    });
  }

  async deactivateEmployee(
    actor: AuthenticatedActor,
    targetId: string,
    dto: DeactivateEmployeeDto,
  ) {
    if (actor.role !== 'cto') {
      throw new ForbiddenException('Only the CTO can deactivate employee accounts.');
    }

    const result = await this.db.withActorTransaction(actor, async (client) => {
      const targetRes = await client.query<{
        role: Role;
        is_active: boolean;
        auth_user_id: string | null;
      }>(
        `SELECT role, is_active, auth_user_id FROM profiles WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [targetId, actor.organizationId],
      );
      const target = targetRes.rows[0];
      if (!target) throw new NotFoundException('Employee not found.');

      if (target.role === 'cto') {
        const ctoCount = await client.query<{ c: string }>(
          `SELECT COUNT(*)::text AS c FROM profiles WHERE organization_id = $1 AND role = 'cto' AND is_active = true`,
          [actor.organizationId],
        );
        if (Number(ctoCount.rows[0].c) <= 1) {
          throw new BadRequestException('Cannot deactivate the last active CTO.');
        }
      }

      await client.query(
        `UPDATE profiles
         SET is_active = false,
             deactivated_reason = $1,
             deactivated_at = now(),
             updated_at = now()
         WHERE id = $2`,
        [dto.reason.trim(), targetId],
      );

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'EMPLOYEE_DEACTIVATED',
        entityType: 'profile',
        entityId: targetId,
        metadata: { reason: dto.reason.trim() },
      });

      return { id: targetId, isActive: false, authUserId: target.auth_user_id };
    });

    if (result.authUserId && this.adminSupabase) {
      await this.adminSupabase.auth.admin.updateUserById(result.authUserId, {
        ban_duration: '876000h',
      });
    }

    return { id: result.id, isActive: false };
  }

  async activateEmployee(actor: AuthenticatedActor, targetId: string) {
    if (actor.role !== 'cto') {
      throw new ForbiddenException('Only the CTO can activate employee accounts.');
    }

    const result = await this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{ id: string; auth_user_id: string | null }>(
        `UPDATE profiles
         SET is_active = true,
             deactivated_reason = NULL,
             deactivated_at = NULL,
             updated_at = now()
         WHERE id = $1 AND organization_id = $2
         RETURNING id, auth_user_id`,
        [targetId, actor.organizationId],
      );
      if (res.rowCount === 0) throw new NotFoundException('Employee not found.');

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'EMPLOYEE_ACTIVATED',
        entityType: 'profile',
        entityId: targetId,
      });

      return res.rows[0];
    });

    if (result.auth_user_id && this.adminSupabase) {
      await this.adminSupabase.auth.admin.updateUserById(result.auth_user_id, {
        ban_duration: 'none',
      });
    }

    return { id: result.id, isActive: true };
  }

  async revokeSessions(actor: AuthenticatedActor, targetId: string) {
    if (actor.role !== 'cto' && actor.profileId !== targetId) {
      throw new ForbiddenException('Not authorized to revoke sessions.');
    }

    const target = await this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{ id: string; auth_user_id: string | null }>(
        `SELECT id, auth_user_id FROM profiles WHERE id = $1 AND organization_id = $2`,
        [targetId, actor.organizationId],
      );
      if (res.rowCount === 0) throw new NotFoundException('Employee not found.');

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'SESSIONS_REVOKED',
        entityType: 'profile',
        entityId: targetId,
      });
      return res.rows[0];
    });

    if (target.auth_user_id && this.adminSupabase) {
      await this.adminSupabase.auth.admin.signOut(target.auth_user_id, 'global').catch(() => {});
    }

    return { revoked: true, employeeId: targetId };
  }

  async initiateRecovery(actor: AuthenticatedActor, targetId: string) {
    if (actor.role !== 'cto') {
      throw new ForbiddenException('Only the CTO can initiate account recovery.');
    }
    const adminAuth = this.ensureAdminAuth();

    const target = await this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{ id: string; email: string }>(
        `SELECT id, email FROM profiles WHERE id = $1 AND organization_id = $2`,
        [targetId, actor.organizationId],
      );
      if (res.rowCount === 0) throw new NotFoundException('Employee not found.');

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'ACCOUNT_RECOVERY_INITIATED',
        entityType: 'profile',
        entityId: targetId,
      });
      return res.rows[0];
    });

    const { data, error } = await adminAuth.auth.admin.generateLink({
      type: 'recovery',
      email: target.email,
    });
    if (error) {
      throw new ServiceUnavailableException(`Recovery failed: ${error.message}`);
    }

    // Never return raw secret action_link in logs; return metadata confirmation
    return {
      initiated: true,
      employeeId: target.id,
      email: target.email,
      hasRecoveryToken: Boolean(data?.properties?.hashed_token),
    };
  }

  async changeOwnEmail(actor: AuthenticatedActor, dto: ChangeEmailDto) {
    const nextEmail = dto.newEmail.trim().toLowerCase();
    const adminAuth = this.ensureAdminAuth();

    const current = await this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{
        id: string;
        email: string;
        auth_user_id: string | null;
        email_change_count: number;
      }>(
        `SELECT id, email, auth_user_id, email_change_count
         FROM profiles
         WHERE id = $1 AND organization_id = $2
         FOR UPDATE`,
        [actor.profileId, actor.organizationId],
      );
      const row = res.rows[0];
      if (!row) {
        throw new NotFoundException('Profile not found.');
      }
      if (nextEmail === row.email.toLowerCase()) {
        throw new BadRequestException('New email must be different from your current email.');
      }
      if (row.email_change_count >= 2) {
        throw new ForbiddenException(
          'Email change limit reached (maximum 2 changes allowed).',
        );
      }
      const dup = await client.query<{ id: string }>(
        `SELECT id FROM profiles WHERE lower(email) = $1 AND id <> $2 LIMIT 1`,
        [nextEmail, actor.profileId],
      );
      if ((dup.rowCount ?? 0) > 0) {
        throw new ConflictException('Email is already in use by another employee.');
      }
      return row;
    });

    if (!current.auth_user_id) {
      throw new ServiceUnavailableException('Auth account is not linked for this profile.');
    }

    const { error: authErr } = await adminAuth.auth.admin.updateUserById(
      current.auth_user_id,
      { email: nextEmail, email_confirm: true },
    );
    if (authErr) {
      throw new ConflictException(`Unable to update Auth email: ${authErr.message}`);
    }

    return this.db.withActorTransaction(actor, async (client) => {
      const upd = await client.query<{ email: string; email_change_count: number }>(
        `UPDATE profiles
         SET email = $1,
             email_change_count = email_change_count + 1,
             updated_at = now()
         WHERE id = $2 AND organization_id = $3 AND email_change_count < 2
         RETURNING email, email_change_count`,
        [nextEmail, actor.profileId, actor.organizationId],
      );
      if (upd.rowCount === 0) {
        throw new ForbiddenException(
          'Email change limit reached (maximum 2 changes allowed).',
        );
      }
      const updated = upd.rows[0];

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'EMPLOYEE_EMAIL_CHANGED',
        entityType: 'profile',
        entityId: actor.profileId,
        metadata: {
          fromEmail: current.email,
          toEmail: updated.email,
          emailChangeCount: updated.email_change_count,
        },
      });

      return {
        email: updated.email,
        emailChangeCount: updated.email_change_count,
        remainingChanges: Math.max(0, 2 - updated.email_change_count),
      };
    });
  }
}
