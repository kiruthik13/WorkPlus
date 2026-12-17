import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { TeamsService } from './teams.service';
import {
  AddTeamMembersDto,
  CreateTeamDto,
  TransferEmployeeDto,
} from './dto/team.dto';

@ApiTags('Teams')
@ApiBearerAuth()
@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  @ApiOperation({ summary: 'List teams authorized for the current actor' })
  list(@CurrentActor() actor: AuthenticatedActor) {
    return this.teamsService.list(actor);
  }

  @Roles('cto', 'manager')
  @Post()
  @ApiOperation({ summary: 'Create a new team with Team Lead and optional members' })
  create(@CurrentActor() actor: AuthenticatedActor, @Body() dto: CreateTeamDto) {
    return this.teamsService.createTeam(actor, dto);
  }

  @Roles('cto', 'manager')
  @Post(':id/members')
  @ApiOperation({ summary: 'Add authorized members to a team' })
  addMembers(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddTeamMembersDto,
  ) {
    return this.teamsService.addMembers(actor, id, dto);
  }

  @Roles('cto', 'manager')
  @Delete(':id/members/:employeeId')
  @ApiOperation({ summary: 'Remove a member from an authorized team (blocks Team Lead removal)' })
  removeMember(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.teamsService.removeMember(actor, id, employeeId);
  }

  @Roles('cto', 'manager')
  @Post('transfer')
  @ApiOperation({ summary: 'Transfer an employee between authorized teams' })
  transfer(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: TransferEmployeeDto,
  ) {
    return this.teamsService.transferEmployee(actor, dto);
  }
}
