import { IsString, IsDateString, IsOptional, IsNumber, IsArray } from 'class-validator';

export class GenerateItineraryDto {
  @IsString()
  destination: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsOptional()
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
  @IsNumber()
  groupSize?: number;

  @IsOptional()
  @IsString()
  specialRequests?: string;

  @IsOptional()
  @IsString()
  tripId?: string;
}
