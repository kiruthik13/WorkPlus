import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class AssignmentSimulationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  taskId?: string;

  @ApiPropertyOptional({ minimum: 15, maximum: 24000 })
  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(24000)
  estimatedMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  candidateIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

export class HandoverPreviewDto {
  @IsUUID()
  employeeId!: string;
}

export type RiskCategory =
  | 'On Track'
  | 'Attention Required'
  | 'At Risk'
  | 'Blocked'
  | 'Overdue'
  | 'Insufficient Data';

export type InsightSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface IntelligenceInsight {
  id: string;
  category: string;
  severity: InsightSeverity;
  title: string;
  explanation: string;
  affectedResource: {
    type: 'task' | 'project' | 'employee' | 'team';
    id: string;
    label: string;
  };
  responsiblePerson: {
    id: string | null;
    name: string;
    role: string | null;
  };
  supportingMetric: string;
  recommendedAction: string;
  actionRoute: string;
  canExecute: boolean;
  requiredPermission: string;
  generatedAt: string;
  dataFreshness: string;
  dataLimitation: string | null;
}
