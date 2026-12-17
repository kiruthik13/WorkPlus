import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { AuditService } from './audit.service';

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Roles('cto', 'manager')
  @Get()
  @ApiOperation({ summary: 'List authorized administrative and operational audit events' })
  list(
    @CurrentActor() actor: AuthenticatedActor,
    @Query('action') action?: string,
    @Query('entityType') entityType?: string,
    @Query('actorId') actorId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auditService.list(actor, {
      action: action?.trim() || undefined,
      entityType: entityType?.trim() || undefined,
      actorId: actorId?.trim() || undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
