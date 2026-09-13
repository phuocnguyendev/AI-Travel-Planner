import { Injectable, BadRequestException } from '@nestjs/common';
import { RouteOptimizerService, RoutePoint, TravelMode } from '../../../infrastructure/routing/route-optimizer.service';

@Injectable()
export class OptimizeRouteUseCase {
  constructor(private optimizer: RouteOptimizerService) {}

  execute(points: RoutePoint[], mode: TravelMode = 'car', startIndex = 0) {
    if (!points?.length) throw new BadRequestException('points is required');
    for (const p of points) {
      if (typeof p.lat !== 'number' || typeof p.lng !== 'number') {
        throw new BadRequestException('each point needs numeric lat/lng');
      }
    }
    return this.optimizer.optimize(points, mode, startIndex);
  }
}
