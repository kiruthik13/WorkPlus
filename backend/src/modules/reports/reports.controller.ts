import { Body, Controller, Get, Header, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsString, MinLength } from 'class-validator';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { DatabaseService } from '../../database/database.service';

class UpsertWeeklyReportDto {
  @IsString()
  @MinLength(3)
  weekLabel!: string;

  @IsString()
  @MinLength(10)
  summaryText!: string;

  @IsIn(['draft', 'submitted'])
  status!: 'draft' | 'submitted';
}

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly db: DatabaseService) {}

  @Get('weekly')
  @ApiOperation({ summary: 'List weekly reports visible to the actor' })
  listWeekly(@CurrentActor() actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT id, employee_id, week_label, summary_text, hours_logged_minutes, status, updated_at, submitted_at
         FROM weekly_reports
         WHERE organization_id = $1
         ORDER BY updated_at DESC`,
        [actor.organizationId],
      );
      return res.rows;
    });
  }

  @Post('weekly')
  @ApiOperation({ summary: 'Save or submit a weekly report' })
  upsertWeekly(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: UpsertWeeklyReportDto,
  ) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `INSERT INTO weekly_reports (organization_id, employee_id, week_label, summary_text, status, submitted_at)
         VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 = 'submitted' THEN now() ELSE NULL END)
         ON CONFLICT (employee_id, week_label)
         DO UPDATE SET
           summary_text = EXCLUDED.summary_text,
           status = EXCLUDED.status,
           submitted_at = CASE WHEN EXCLUDED.status = 'submitted' THEN now() ELSE weekly_reports.submitted_at END,
           updated_at = now()
         RETURNING *`,
        [actor.organizationId, actor.profileId, dto.weekLabel, dto.summaryText, dto.status],
      );
      return res.rows[0];
    });
  }

  @Get('export/csv')
  @Header('Content-Type', 'text/csv')
  @ApiOperation({ summary: 'Export authorized tasks as CSV' })
  async exportCsv(@CurrentActor() actor: AuthenticatedActor): Promise<string> {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query<{
        task_code: string;
        title: string;
        status: string;
        priority: string;
        due_date: string;
        progress_percent: number;
      }>(
        `SELECT task_code, title, status, priority, due_date::text, progress_percent
         FROM tasks
         WHERE organization_id = $1 AND is_archived = false
         ORDER BY due_date ASC`,
        [actor.organizationId],
      );
      const header = 'Code,Title,Status,Priority,DueDate,ProgressPercent';
      const rows = res.rows.map(
        (r) =>
          `"${r.task_code}","${r.title.replace(/"/g, '""')}","${r.status}","${r.priority}","${r.due_date}",${r.progress_percent}`,
      );
      return [header, ...rows].join('\n');
    });
  }
}
