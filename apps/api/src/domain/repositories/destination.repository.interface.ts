import { DestinationEntity } from '../entities/destination.entity';

export const DESTINATION_REPOSITORY = 'DESTINATION_REPOSITORY';

export interface IDestinationQuery {
  search?: string;
  region?: string;
  tag?: string;
  page?: number;
  limit?: number;
}

export interface IDestinationRepository {
  findAll(query: IDestinationQuery): Promise<{ data: DestinationEntity[]; meta: any }>;
  findBySlug(slug: string): Promise<DestinationEntity | null>;
  findById(id: string): Promise<DestinationEntity | null>;
  create(data: any): Promise<DestinationEntity>;
  getPlacesBySlug(slug: string): Promise<any[]>;
  semanticSearch(vectorStr: string, limit: number, region?: string): Promise<any[]>;
  getTrending(limit: number): Promise<DestinationEntity[]>;
  findPlaceCoordsByNames(names: string[]): Promise<{ name: string; lat: number; lng: number; type: string }[]>;
  getDestinationCentroid(name: string): Promise<{ lat: number; lng: number } | null>;
}
