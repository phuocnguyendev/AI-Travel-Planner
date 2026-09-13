import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { SearchDestinationsUseCase } from '../../application/use-cases/search/search-destinations.use-case';
import { AutocompleteUseCase } from '../../application/use-cases/search/autocomplete.use-case';
import { NearbyPlacesUseCase } from '../../application/use-cases/search/nearby-places.use-case';
import { ReindexUseCase } from '../../application/use-cases/search/reindex.use-case';
import { SearchDestinationsQueryDto, AutocompleteQueryDto, NearbyPlacesQueryDto } from '../dto/search/search.dto';

@ApiTags('Search')
@Controller('search')
export class SearchController {
  constructor(
    private searchDestinations: SearchDestinationsUseCase,
    private autocomplete: AutocompleteUseCase,
    private nearbyPlaces: NearbyPlacesUseCase,
    private reindex: ReindexUseCase,
  ) {}

  @ApiOperation({ summary: 'Full-text search destinations (Elasticsearch) with fuzzy match, filters and facets' })
  @Get('destinations')
  destinations(@Query() query: SearchDestinationsQueryDto) {
    return this.searchDestinations.execute(query);
  }

  @ApiOperation({ summary: 'Autocomplete / typeahead for destinations' })
  @Get('autocomplete')
  suggest(@Query() query: AutocompleteQueryDto) {
    return this.autocomplete.execute(query.query, query.limit ?? 6);
  }

  @ApiOperation({ summary: 'Find places near a coordinate (geo search, sorted by distance)' })
  @Get('places/nearby')
  nearby(@Query() query: NearbyPlacesQueryDto) {
    return this.nearbyPlaces.execute({
      lat: query.lat,
      lng: query.lng,
      radiusKm: query.radiusKm,
      query: query.query,
      type: query.type,
      limit: query.limit,
    });
  }

  @ApiOperation({ summary: 'Rebuild Elasticsearch indices from Postgres (admin)' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('reindex')
  reindexAll() {
    return this.reindex.execute();
  }
}
