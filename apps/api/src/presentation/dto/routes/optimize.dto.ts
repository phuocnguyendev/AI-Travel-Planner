import { IsArray, IsIn, IsOptional, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class RoutePointDto {
  @IsOptional() id?: string;
  @IsOptional() name?: string;

  @Type(() => Number)
  @IsNumber()
  lat: number;

  @Type(() => Number)
  @IsNumber()
  lng: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  durationMin?: number;
}

export class OptimizeRouteDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RoutePointDto)
  points: RoutePointDto[];

  @IsOptional()
  @IsIn(['walking', 'car', 'transit'])
  mode?: 'walking' | 'car' | 'transit';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  startIndex?: number;
}
