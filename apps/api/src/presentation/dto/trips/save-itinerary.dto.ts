import { IsArray } from 'class-validator';

export class SaveItineraryDto {
  @IsArray()
  itineraries: any[];
}
