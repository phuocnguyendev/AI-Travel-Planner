import { IsString, IsArray, IsOptional, IsObject, IsNumber } from 'class-validator';

export class ExtractConstraintsDto {
  @IsString()
  text: string;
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
