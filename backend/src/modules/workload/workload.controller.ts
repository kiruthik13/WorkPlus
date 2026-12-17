import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsInt, IsUUID, Min } from 'class-validator';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { AuthenticatedActor } from '../../common/types/domain.types';
import { WorkloadService } from './workload.service';

class SimulateAssignmentDto {
  @IsUUID()
  employeeId!: string;

  @IsInt()
  @Min(1)
  additionalMinutes!: number;
}

@ApiTags('Workload')
@ApiBearerAuth()
@Controller('workload')
export class WorkloadController {
  constructor(private readonly workloadService: WorkloadService) {}

  @Get('employees')
  @ApiOperation({ summary: 'Compute explainable employee capacity utilization' })
  getEmployees(@CurrentActor() actor: AuthenticatedActor) {
    return this.workloadService.getEmployeeWorkloads(actor);
  }

  @Post('simulate')
  @ApiOperation({ summary: 'Simulate task assignment impact on employee capacity' })
  simulate(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: SimulateAssignmentDto,
  ) {
    return this.workloadService.simulateAssignment(
      actor,
      dto.employeeId,
      dto.additionalMinutes,
    );
  }
}
