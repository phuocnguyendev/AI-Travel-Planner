import { Injectable, BadRequestException } from '@nestjs/common';
import { ElasticsearchService } from '../../../infrastructure/external/search/elasticsearch.service';

export interface NearbyPlacesInput {
  lat: number;
  lng: number;
  radiusKm?: number;
  query?: string;
  type?: string;
  limit?: number;
}

@Injectable()
export class NearbyPlacesUseCase {
  constructor(private es: ElasticsearchService) {}

  async execute(input: NearbyPlacesInput) {
    if (input.lat == null || input.lng == null || isNaN(input.lat) || isNaN(input.lng)) {
      throw new BadRequestException('lat and lng are required');
    }
    const results = await this.es.searchNearbyPlaces({
      lat: input.lat,
      lng: input.lng,
      radiusKm: input.radiusKm,
      query: input.query,
      type: input.type,
      size: input.limit ?? 20,
    });
    // Geo search has no Postgres fallback here (needs the geo_point index).
    return { engine: this.es.isEnabled() ? 'elasticsearch' : 'unavailable', results: results ?? [] };
  }
}
