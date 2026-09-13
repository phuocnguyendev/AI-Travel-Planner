import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../../domain/repositories/destination.repository.interface';
import { RouteOptimizerService, TravelMode } from '../../../infrastructure/routing/route-optimizer.service';

/**
 * Optimizes a walking/driving/transit route through all the places of a
 * destination (real coordinates from the DB) — a concrete, working demo of
 * route optimization on seeded data.
 */
@Injectable()
export class OptimizeDestinationRouteUseCase {
  constructor(
    @Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository,
    private optimizer: RouteOptimizerService,
  ) {}

  async execute(slug: string, mode: TravelMode = 'car') {
    const places = await this.destRepo.getPlacesBySlug(slug);
    if (!places?.length) throw new NotFoundException('No places found for this destination');

    const points = places.map((p: any) => ({
      id: p.id,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      type: p.type,
      rating: p.rating,
    }));

    const result = this.optimizer.optimize(points, mode, 0);
    // Attach a numbered, ordered stop list for the UI/map.
    const stops = result.points.map((p: any, i: number) => ({ order: i + 1, ...p }));
    return { slug, ...result, stops };
  }
}
