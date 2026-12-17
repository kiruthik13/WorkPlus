import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Role } from '../../../common/types/domain.types';

export class ProvisionEmployeeDto {
  @ApiProperty({ example: '20260991', description: '8-digit Work ID (Bio ID)' })
  @IsString()
  @Matches(/^[0-9]{8}$/, { message: 'Work ID must contain exactly 8 digits.' })
  employeeCode!: string;

  @ApiProperty({ example: 'Neha Kapoor' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'neha.kapoor@workpulse.io' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Backend Engineer' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title!: string;

  @ApiProperty({ enum: ['cto', 'manager', 'team_lead', 'member'] })
  @IsIn(['cto', 'manager', 'team_lead', 'member'])
  role!: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teamId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  managerId?: string;

  @ApiPropertyOptional({ minimum: 60, maximum: 5040 })
  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(5040)
  weeklyCapacityMinutes?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @ApiPropertyOptional({ minimum: 0, maximum: 50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  experienceYears?: number;

  @ApiPropertyOptional({ minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  initialPassword?: string;
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional({ enum: ['available', 'busy', 'in_meeting', 'on_leave', 'overallocated'] })
  @IsOptional()
  @IsIn(['available', 'busy', 'in_meeting', 'on_leave', 'overallocated'])
  availability?: string;

  @ApiPropertyOptional({ minimum: 60, maximum: 5040 })
  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(5040)
  weeklyCapacityMinutes?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 5040 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5040)
  plannedLeaveMinutes?: number;

  @ApiPropertyOptional({ example: '20260991', description: '8-digit Work ID (Bio ID)' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{8}$/, { message: 'Work ID must contain exactly 8 digits.' })
  employeeCode?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];
}

export class RoleChangeDto {
  @ApiProperty({ enum: ['cto', 'manager', 'team_lead', 'member'] })
  @IsIn(['cto', 'manager', 'team_lead', 'member'])
  newRole!: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  newManagerId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class DeactivateEmployeeDto {
  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class ChangeEmailDto {
  @ApiProperty({ example: 'employee.updated@company.com' })
  @IsEmail()
  newEmail!: string;
}
