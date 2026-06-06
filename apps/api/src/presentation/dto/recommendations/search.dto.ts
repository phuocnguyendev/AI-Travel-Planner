import { IsString, IsOptional, IsNumber, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';

export class SemanticSearchDto {
  @IsString()
  query: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsEnum(['north', 'central', 'south'])
  region?: string;
}

export class SimilarDestinationsDto {
  @IsString()
  destinationId: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  limit?: number;
}
