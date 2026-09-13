import { IsString, IsOptional, IsNumber, IsArray, IsIn, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class RegenerateDayDto {
  @IsString()
  destination: string;

  @Type(() => Number)
  @IsNumber()
  totalDays: number;

  @Type(() => Number)
  @IsNumber()
  day: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  budget?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  interests?: string[];

  @IsOptional()
  @IsString()
  travelStyle?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  groupSize?: number;

  @IsOptional()
  @IsArray()
  currentDays?: any[];
}

export class AdjustItineraryDto {
  @IsArray()
  days: any[];

  @IsOptional()
  @IsIn(['more_food', 'more_sightseeing', 'less_walking', 'cheaper'])
  command?: string;

  @IsOptional()
  @IsString()
  instruction?: string;
}

export class PlanBudgetDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  total: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  days: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  groupSize?: number;

  @IsOptional()
  @IsString()
  travelStyle?: string;
}

export class CheckBudgetDto {
  @Type(() => Number)
  @IsNumber()
  budget: number;

  @IsArray()
  days: any[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  groupSize?: number;
}
