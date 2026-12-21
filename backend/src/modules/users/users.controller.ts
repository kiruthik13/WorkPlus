import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import {
  ChangeEmailDto,
  DeactivateEmployeeDto,
  ProvisionEmployeeDto,
  RoleChangeDto,
  UpdateEmployeeDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

class UpdateAvailabilityDto {
  @IsIn(['available', 'busy', 'in_meeting', 'on_leave', 'overallocated'])
  availability!: string;
}

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List employees visible to the authenticated actor' })
  list(@CurrentActor() actor: AuthenticatedActor) {
    return this.usersService.listAuthorized(actor);
  }

  @Roles('cto', 'manager', 'team_lead')
  @Post('provision')
  @ApiOperation({ summary: 'Provision a new employee in Supabase Auth and PostgreSQL' })
  provision(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: ProvisionEmployeeDto,
  ) {
    return this.usersService.provisionEmployee(actor, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get employee profile by ID' })
  getById(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.getById(actor, id);
  }

  @Get(':id/activity')
  @ApiOperation({ summary: 'Get employee last login, weekly worked hours, and recent work activity' })
  getActivity(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.getEmployeeActivity(actor, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update employee profile with field-level authorization' })
  update(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.usersService.updateEmployee(actor, id, dto);
  }

  @Patch(':id/availability')
  @ApiOperation({ summary: 'Update employee availability status' })
  updateAvailability(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAvailabilityDto,
  ) {
    return this.usersService.updateAvailability(actor, id, dto.availability);
  }

  @Post('me/change-email')
  @ApiOperation({ summary: 'Change own login email (maximum 2 changes per user)' })
  changeOwnEmail(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: ChangeEmailDto,
  ) {
    return this.usersService.changeOwnEmail(actor, dto);
  }

  @Roles('cto', 'manager')
  @Post(':id/role-change/preview')
  @ApiOperation({ summary: 'Preview active responsibilities before role change or deactivation' })
  previewImpact(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.previewRoleOrDeactivationImpact(actor, id);
  }

  @Roles('cto')
  @Post(':id/role-change')
  @ApiOperation({ summary: 'Change employee role and reporting superior (CTO only)' })
  changeRole(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RoleChangeDto,
  ) {
    return this.usersService.changeRole(actor, id, dto);
  }

  @Roles('cto')
  @Post(':id/deactivate')
  @ApiOperation({ summary: 'Deactivate employee account and revoke access immediately (CTO only)' })
  deactivate(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeactivateEmployeeDto,
  ) {
    return this.usersService.deactivateEmployee(actor, id, dto);
  }

  @Roles('cto')
  @Post(':id/activate')
  @ApiOperation({ summary: 'Reactivate a suspended or deactivated employee account (CTO only)' })
  activate(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.activateEmployee(actor, id);
  }

  @Post(':id/revoke-sessions')
  @ApiOperation({ summary: 'Revoke active sessions for an employee (CTO or self)' })
  revokeSessions(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.revokeSessions(actor, id);
  }

  @Roles('cto')
  @Post(':id/recovery')
  @ApiOperation({ summary: 'Initiate administrator-assisted account recovery (CTO only)' })
  recovery(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.usersService.initiateRecovery(actor, id);
  }
}
