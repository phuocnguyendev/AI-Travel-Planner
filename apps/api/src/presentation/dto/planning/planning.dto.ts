import { IsString, IsArray, IsOptional, IsObject, IsNumber, IsDateString } from 'class-validator';

export class ExtractConstraintsDto {
  @IsString()
  text: string;
}

export class PlanTripDto {
  @IsString()
  destination: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsOptional() @IsNumber() budget?: number;
  @IsOptional() @IsNumber() groupSize?: number;
  @IsOptional() @IsArray() interests?: string[];
  @IsOptional() @IsString() travelStyle?: string;
  @IsOptional() @IsString() freeText?: string;
  @IsOptional() @IsObject() constraints?: any;
  @IsOptional() @IsString() tripId?: string;
}

export class ValidateItineraryDto {
  @IsArray()
  days: any[];

  @IsOptional()
  @IsObject()
  constraints?: any;

  @IsOptional()
  @IsNumber()
  travelers?: number;
}
