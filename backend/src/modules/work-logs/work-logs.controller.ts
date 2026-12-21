import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { Roles } from '../../common/decorators/auth.decorators';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { DatabaseService } from '../../database/database.service';

class StartTimerDto {
  @IsUUID()
  taskId!: string;
}

class StopTimerDto {
  @IsOptional()
  @IsString()
  note?: string;
}

@ApiTags('WorkLogs')
@ApiBearerAuth()
@Controller('work-logs')
export class WorkLogsController {
  constructor(private readonly db: DatabaseService) {}

  @Get('timer/active')
  @ApiOperation({ summary: 'Get active or paused work session for the current employee' })
  getActive(@CurrentActor() actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT * FROM work_sessions WHERE employee_id = $1 AND status IN ('active', 'paused') LIMIT 1`,
        [actor.profileId],
      );
      return res.rows[0] ?? null;
    });
  }

  @Roles('cto', 'manager', 'team_lead')
  @Get('timer/team-active')
  @ApiOperation({ summary: 'Get active/paused work timer sessions visible to seniors (CTO/Manager/Team Lead)' })
  getTeamActive(@CurrentActor() actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT ws.id, ws.task_id, ws.employee_id, ws.status, ws.started_at, ws.paused_at, ws.accumulated_seconds,
                p.name AS employee_name, p.role AS employee_role, p.title AS employee_title,
                p.weekly_capacity_minutes,
                COALESCE((
                  SELECT SUM(wl.logged_minutes)::integer
                  FROM work_logs wl
                  WHERE wl.organization_id = ws.organization_id
                    AND wl.employee_id = ws.employee_id
                    AND wl.logged_at >= date_trunc('week', now())
                ), 0) AS week_logged_minutes,
                t.task_code, t.title AS task_title
         FROM work_sessions ws
         JOIN profiles p ON p.id = ws.employee_id
         JOIN tasks t ON t.id = ws.task_id
         WHERE ws.organization_id = $1 AND ws.status IN ('active', 'paused')
         ORDER BY (ws.status = 'active') DESC, ws.started_at DESC`,
        [actor.organizationId],
      );
      return res.rows;
    });
  }

  @Post('timer/start')
  @ApiOperation({ summary: 'Start or resume a work timer session on a task' })
  start(@CurrentActor() actor: AuthenticatedActor, @Body() dto: StartTimerDto) {
    return this.db.withActorTransaction(actor, async (client) => {
      const existing = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM work_sessions WHERE employee_id = $1 AND status IN ('active', 'paused')`,
        [actor.profileId],
      );
      if ((existing.rowCount ?? 0) > 0) {
        throw new BadRequestException('An active or paused timer session already exists.');
      }
      const res = await client.query(
        `INSERT INTO work_sessions (organization_id, task_id, employee_id, status)
         VALUES ($1, $2, $3, 'active') RETURNING *`,
        [actor.organizationId, dto.taskId, actor.profileId],
      );
      return res.rows[0];
    });
  }

  @Post('timer/pause')
  @ApiOperation({ summary: 'Pause an active work timer session and accumulate elapsed seconds' })
  pause(@CurrentActor() actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `UPDATE work_sessions
         SET status = 'paused',
             paused_at = now(),
             accumulated_seconds = accumulated_seconds + GREATEST(0, EXTRACT(EPOCH FROM (now() - started_at))::integer)
         WHERE employee_id = $1 AND status = 'active'
         RETURNING *`,
        [actor.profileId],
      );
      if (res.rowCount === 0) {
        throw new BadRequestException('No active running timer session to pause.');
      }
      return res.rows[0];
    });
  }

  @Post('timer/resume')
  @ApiOperation({ summary: 'Resume a paused work timer session' })
  resume(@CurrentActor() actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `UPDATE work_sessions
         SET status = 'active',
             started_at = now(),
             paused_at = NULL
         WHERE employee_id = $1 AND status = 'paused'
         RETURNING *`,
        [actor.profileId],
      );
      if (res.rowCount === 0) {
        throw new BadRequestException('No paused timer session to resume.');
      }
      return res.rows[0];
    });
  }

  @Post('timer/stop')
  @ApiOperation({ summary: 'Stop active or paused timer session and record work log' })
  stop(@CurrentActor() actor: AuthenticatedActor, @Body() dto: StopTimerDto) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{
        id: string;
        task_id: string;
        started_at: string;
        accumulated_seconds: number;
      }>(
        `UPDATE work_sessions
         SET status = 'stopped', ended_at = now(),
             accumulated_seconds = accumulated_seconds + CASE
               WHEN status = 'active' THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - started_at))::integer)
               ELSE 0
             END
         WHERE employee_id = $1 AND status IN ('active', 'paused')
         RETURNING id, task_id, started_at, accumulated_seconds`,
        [actor.profileId],
      );
      const session = res.rows[0];
      if (!session) {
        return { stopped: false };
      }
      const minutes = Math.max(1, Math.round(session.accumulated_seconds / 60));
      await client.query(
        `INSERT INTO work_logs (organization_id, task_id, employee_id, logged_minutes, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [actor.organizationId, session.task_id, actor.profileId, minutes, dto.note ?? 'Timer session'],
      );
      await client.query(
        `UPDATE tasks SET actual_minutes = actual_minutes + $1 WHERE id = $2`,
        [minutes, session.task_id],
      );
      return { stopped: true, loggedMinutes: minutes, taskId: session.task_id };
    });
  }
}
