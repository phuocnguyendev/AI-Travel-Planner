import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { GetDestinationsUseCase } from '../../application/use-cases/destinations/get-destinations.use-case';
import { GetDestinationUseCase } from '../../application/use-cases/destinations/get-destination.use-case';
import { GetDestinationPlacesUseCase } from '../../application/use-cases/destinations/get-destination-places.use-case';
import { DestinationPrismaRepository } from '../../infrastructure/database/repositories/destination.prisma-repository';

@ApiTags('Destinations')
@Controller('destinations')
export class DestinationsController {
  constructor(
    private getDestinationsUseCase: GetDestinationsUseCase,
    private getDestinationUseCase: GetDestinationUseCase,
    private getDestinationPlacesUseCase: GetDestinationPlacesUseCase,
    private destRepo: DestinationPrismaRepository,
  ) {}

  @ApiOperation({ summary: 'List destinations' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'region', required: false })
  @ApiQuery({ name: 'tag', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @Get()
  findAll(@Query() query: any) {
    return this.getDestinationsUseCase.execute(query);
  }

  @ApiOperation({ summary: 'Seed Vietnam destinations' })
  @Get('seed')
  seed() {
    return this.destRepo.seedVietnamDestinations();
  }

  @ApiOperation({ summary: 'Seed destination places' })
  @Get('places/seed')
  seedPlaces() {
    return this.destRepo.seedPlaces();
  }

  @ApiOperation({ summary: 'Get destination by slug' })
  @Get(':slug')
  findOne(@Param('slug') slug: string) {
    return this.getDestinationUseCase.execute(slug);
  }

  @ApiOperation({ summary: 'Get places of a destination' })
  @Get(':slug/places')
  getPlaces(@Param('slug') slug: string) {
    return this.getDestinationPlacesUseCase.execute(slug);
  }

  @ApiOperation({ summary: 'Create destination (admin)' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() dto: any) {
    return this.destRepo.create(dto);
  }
}
