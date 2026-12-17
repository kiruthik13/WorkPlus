import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateTeamDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(16)
  code!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @ApiProperty()
  @IsString()
  department!: string;

  @ApiProperty()
  @IsUUID()
  managerId!: string;

  @ApiProperty()
  @IsUUID()
  leadId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  memberIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;
}

export class AddTeamMembersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  employeeIds!: string[];
}

export class TransferEmployeeDto {
  @ApiProperty()
  @IsUUID()
  employeeId!: string;

  @ApiProperty()
  @IsUUID()
  toTeamId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  handoverSummary?: string;
}
