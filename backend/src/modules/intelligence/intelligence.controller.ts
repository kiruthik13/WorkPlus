import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentActor } from '../../common/decorators/current-actor.decorator';
import { Roles } from '../../common/decorators/auth.decorators';
import { AuthenticatedActor } from '../../common/types/domain.types';
import {
  AssignmentSimulationDto,
  HandoverPreviewDto,
} from './dto/intelligence.dto';
import { IntelligenceService } from './intelligence.service';

@ApiTags('Intelligence')
@ApiBearerAuth()
@Controller('intelligence')
export class IntelligenceController {
  constructor(private readonly intelligence: IntelligenceService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get aggregated role-aware V4 dashboard intelligence' })
  getDashboard(@CurrentActor() actor: AuthenticatedActor) {
    return this.intelligence.getDashboardIntelligence(actor);
  }

  @Get('actions')
  @ApiOperation({ summary: 'Get deduplicated, severity-ranked Intelligent Action Center items' })
  getActions(@CurrentActor() actor: AuthenticatedActor) {
    return this.intelligence.getActions(actor);
  }

  @Get('delivery-risks')
  @ApiOperation({ summary: 'Get rule-based delivery risk forecasts for authorized tasks and projects' })
  getDeliveryRisks(@CurrentActor() actor: AuthenticatedActor) {
    return this.intelligence.getDeliveryRisks(actor);
  }

  @Get('tasks/:id/forecast')
  @ApiOperation({ summary: 'Get delivery risk forecast for a single authorized task' })
  getTaskForecast(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.intelligence.getTaskForecast(actor, id);
  }

  @Roles('cto', 'manager', 'team_lead')
  @Post('assignment-simulation')
  @ApiOperation({ summary: 'Run read-only What-If Assignment Simulation across eligible employees' })
  simulateAssignment(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: AssignmentSimulationDto,
  ) {
    return this.intelligence.simulateAssignment(actor, dto);
  }

  @Get('tasks/:id/dependency-impact')
  @ApiOperation({ summary: 'Get cycle-safe Bottleneck Dependency Impact Map with cross-team masking' })
  getDependencyImpact(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.intelligence.getDependencyImpact(actor, id);
  }

  @Get('tasks/:id/delegation-trace')
  @ApiOperation({ summary: 'Get hierarchical CTO -> Manager -> Team Lead -> Member Delegation Trace' })
  getDelegationTrace(
    @CurrentActor() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.intelligence.getDelegationTrace(actor, id);
  }

  @Get('review-insights')
  @ApiOperation({ summary: 'Get review queue wait times, first-pass approval rate, and rework intelligence' })
  getReviewInsights(@CurrentActor() actor: AuthenticatedActor) {
    return this.intelligence.getReviewInsights(actor);
  }

  @Get('focus-plan')
  @ApiOperation({ summary: 'Get personalized Daily Focus Plan based on capacity, dependencies, and urgency' })
  getFocusPlan(@CurrentActor() actor: AuthenticatedActor) {
    return this.intelligence.getFocusPlan(actor);
  }

  @Get('daily-brief')
  @ApiOperation({ summary: 'Get role-tailored Daily Work Brief' })
  getDailyBrief(@CurrentActor() actor: AuthenticatedActor) {
    return this.intelligence.getDailyBrief(actor);
  }

  @Get('daily-summary')
  @ApiOperation({ summary: 'Get server-authoritative End-of-Day Work Summary draft' })
  getDailySummary(
    @CurrentActor() actor: AuthenticatedActor,
    @Query('date') date?: string,
  ) {
    return this.intelligence.getDailySummary(actor, date);
  }

  @Get('effort-analysis')
  @ApiOperation({ summary: 'Get Estimated vs Actual Effort variance intelligence' })
  getEffortAnalysis(@CurrentActor() actor: AuthenticatedActor) {
    return this.intelligence.getEffortAnalysis(actor);
  }

  @Roles('cto', 'manager')
  @Post('handover-preview')
  @ApiOperation({ summary: 'Preview read-only task handover impact and replacement candidates' })
  previewHandover(
    @CurrentActor() actor: AuthenticatedActor,
    @Body() dto: HandoverPreviewDto,
  ) {
    return this.intelligence.previewHandover(actor, dto.employeeId);
  }
}
