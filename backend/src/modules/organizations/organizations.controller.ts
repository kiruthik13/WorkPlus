import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';

class UpdateOrgSettingsDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  timezone?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  workingDays?: string[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(16)
  standardWorkingHours?: number;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(5040)
  defaultWeeklyCapacityMinutes?: number;

  @IsOptional()
  @IsBoolean()
  requireReviewByDefault?: boolean;
}

@ApiTags('Organization')
@ApiBearerAuth()
@Controller('organization')
export class OrganizationsController {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  @Get('settings')
  @ApiOperation({ summary: 'Read company operational settings' })
  getSettings(@CurrentActor() actor: AuthenticatedActor) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `SELECT id, slug, name, timezone, working_days, standard_working_hours,
                default_weekly_capacity_minutes, require_review_by_default, updated_at
         FROM organizations WHERE id = $1`,
        [actor.organizationId],
      );
      return res.rows[0];
    });
  }

  @Roles('cto')
  @Patch('settings')
  @ApiOperation({ summary: 'Update company operational settings (CTO only)' })
  updateSettings(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: UpdateOrgSettingsDto,
  ) {
    return this.db.withActorTransaction(actor, async (client) => {
      const res = await client.query(
        `UPDATE organizations
         SET name = COALESCE($1, name),
             timezone = COALESCE($2, timezone),
             working_days = COALESCE($3, working_days),
             standard_working_hours = COALESCE($4, standard_working_hours),
             default_weekly_capacity_minutes = COALESCE($5, default_weekly_capacity_minutes),
             require_review_by_default = COALESCE($6, require_review_by_default),
             updated_at = now()
         WHERE id = $7
         RETURNING id, slug, name, timezone, working_days, standard_working_hours,
                   default_weekly_capacity_minutes, require_review_by_default, updated_at`,
        [
          dto.name?.trim() ?? null,
          dto.timezone?.trim() ?? null,
          dto.workingDays ?? null,
          dto.standardWorkingHours ?? null,
          dto.defaultWeeklyCapacityMinutes ?? null,
          dto.requireReviewByDefault ?? null,
          actor.organizationId,
        ],
      );

      await this.audit.record(client, {
        organizationId: actor.organizationId,
        actorId: actor.profileId,
        action: 'ORGANIZATION_SETTINGS_UPDATED',
        entityType: 'organization',
        entityId: actor.organizationId,
        metadata: { ...dto },
      });

      return res.rows[0];
    });
  }
}
