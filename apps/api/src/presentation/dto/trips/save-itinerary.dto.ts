import { IsArray, IsOptional, IsString } from 'class-validator';

export class SaveItineraryDto {
  @IsArray()
  itineraries: any[];

  @IsOptional()
  @IsString()
  label?: string;
}
