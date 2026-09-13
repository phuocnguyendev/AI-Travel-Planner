import { Controller, Post, Get, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { OptimizeRouteUseCase } from '../../application/use-cases/routes/optimize-route.use-case';
import { OptimizeDestinationRouteUseCase } from '../../application/use-cases/routes/optimize-destination-route.use-case';
import { OptimizeRouteDto } from '../dto/routes/optimize.dto';
import { TravelMode } from '../../infrastructure/routing/route-optimizer.service';

@ApiTags('Routes')
@Controller('routes')
export class RoutesController {
  constructor(
    private optimizeRoute: OptimizeRouteUseCase,
    private optimizeDestination: OptimizeDestinationRouteUseCase,
  ) {}

  @ApiOperation({ summary: 'Optimize the visiting order of a set of points (nearest-neighbor + 2-opt)' })
  @Post('optimize')
  optimize(@Body() dto: OptimizeRouteDto) {
    return this.optimizeRoute.execute(dto.points, dto.mode || 'car', dto.startIndex || 0);
  }

  @ApiOperation({ summary: 'Optimize a route through all places of a destination' })
  @ApiQuery({ name: 'mode', required: false, enum: ['walking', 'car', 'transit'] })
  @Get('destination/:slug')
  destination(@Param('slug') slug: string, @Query('mode') mode?: TravelMode) {
    return this.optimizeDestination.execute(slug, mode || 'car');
  }
}
