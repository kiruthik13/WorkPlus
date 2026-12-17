import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { ProjectsService } from './projects.service';

class DecideApprovalDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';
}

@ApiTags('Projects')
@ApiBearerAuth()
@Controller()
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get('projects')
  @ApiOperation({ summary: 'List company projects and milestones' })
  listProjects(@CurrentActor() actor: AuthenticatedActor) {
    return this.projectsService.list(actor);
  }

  @Roles('cto', 'manager')
  @Get('strategic-approvals')
  @ApiOperation({ summary: 'List strategic approvals for CTO/Managers' })
  listApprovals(@CurrentActor() actor: AuthenticatedActor) {
    return this.projectsService.listStrategicApprovals(actor);
  }

  @Roles('cto')
  @Post('strategic-approvals/:id/decide')
  @ApiOperation({ summary: 'Approve or reject a pending strategic approval (CTO only)' })
  decideApproval(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideApprovalDto,
  ) {
    return this.projectsService.decideStrategicApproval(actor, id, dto.decision);
  }
}
