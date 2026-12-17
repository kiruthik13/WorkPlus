import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { ProjectsService } from './projects.service';

class CreateProjectDto {
  @IsString()
  @MinLength(2)
  @MaxLength(12)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  targetEndDate?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  teamIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  memberIds?: string[];
}

class UpdateProjectMembersDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  addMemberIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  removeMemberIds?: string[];
}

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
  @Post('projects')
  @ApiOperation({ summary: 'Create a new company project (CTO or Manager)' })
  createProject(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.createProject(actor, dto);
  }

  @Roles('cto', 'manager', 'team_lead')
  @Patch('projects/:id/members')
  @ApiOperation({ summary: 'Add or remove project members (CTO, Manager, or assigned Team Lead)' })
  updateProjectMembers(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectMembersDto,
  ) {
    return this.projectsService.updateProjectMembers(actor, id, dto);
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
