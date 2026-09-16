import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { GetDestinationsUseCase } from '../../application/use-cases/destinations/get-destinations.use-case';
import { GetDestinationUseCase } from '../../application/use-cases/destinations/get-destination.use-case';
import { GetDestinationPlacesUseCase } from '../../application/use-cases/destinations/get-destination-places.use-case';
import { DestinationPrismaRepository } from '../../infrastructure/database/repositories/destination.prisma-repository';
import { ElasticsearchService } from '../../infrastructure/external/search/elasticsearch.service';
import { RabbitMQService } from '../../infrastructure/external/messaging/rabbitmq.service';

@ApiTags('Destinations')
@Controller('destinations')
export class DestinationsController {
  constructor(
    private getDestinationsUseCase: GetDestinationsUseCase,
    private getDestinationUseCase: GetDestinationUseCase,
    private getDestinationPlacesUseCase: GetDestinationPlacesUseCase,
    private destRepo: DestinationPrismaRepository,
    private es: ElasticsearchService,
    private mq: RabbitMQService,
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

  @ApiOperation({ summary: 'Resolve a representative coordinate for a destination name (real Place data)' })
  @Get('resolve-coords')
  resolveCoords(@Query('name') name: string) {
    return this.destRepo.getDestinationCentroid(name || '');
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
  async create(@Body() dto: any) {
    const dest = await this.destRepo.create(dto);
    await this.es.indexDestination(dest);
    await this.mq.publishCrawl(dest.slug, dest.id);
    return dest;
  }
}
