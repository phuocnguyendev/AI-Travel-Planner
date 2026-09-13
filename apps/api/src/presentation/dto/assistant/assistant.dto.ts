import { IsString, IsArray, IsOptional, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';

export class TripAssistantDto {
  @IsArray()
  days: any[];

  @IsString()
  message: string;

  @IsOptional()
  @IsString()
  context?: string;
}

export class WeatherAdjustDto {
  @IsArray()
  days: any[];

  @Type(() => Number)
  @IsNumber()
  lat: number;

  @Type(() => Number)
  @IsNumber()
  lng: number;

  @IsOptional()
  @IsString()
  date?: string;

  @IsOptional()
  @IsString()
  place?: string;
}
