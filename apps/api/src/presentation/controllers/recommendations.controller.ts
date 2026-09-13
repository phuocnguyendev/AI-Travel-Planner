import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { SemanticSearchUseCase } from '../../application/use-cases/recommendations/semantic-search.use-case';
import { GetTrendingUseCase } from '../../application/use-cases/recommendations/get-trending.use-case';
import { GetPersonalizedUseCase } from '../../application/use-cases/recommendations/get-personalized.use-case';
import { SuggestTripUseCase } from '../../application/use-cases/recommendations/suggest-trip.use-case';
import { GetSimilarUseCase } from '../../application/use-cases/recommendations/get-similar.use-case';
import { SearchPlacesUseCase } from '../../application/use-cases/recommendations/search-places.use-case';
import { HotelService } from '../../infrastructure/recommendation/hotel.service';

@ApiTags('Recommendations')
@Controller('recommendations')
export class RecommendationsController {
  constructor(
    private semanticSearch: SemanticSearchUseCase,
    private getTrending: GetTrendingUseCase,
    private getPersonalized: GetPersonalizedUseCase,
    private suggestTrip: SuggestTripUseCase,
    private getSimilar: GetSimilarUseCase,
    private searchPlaces: SearchPlacesUseCase,
    private hotels: HotelService,
  ) {}

  @ApiOperation({ summary: 'Recommend hotels by itinerary compatibility for a destination' })
  @Get('hotels/:slug')
  hotelsFor(@Param('slug') slug: string) {
    return this.hotels.recommend(slug);
  }

  @ApiOperation({ summary: 'Trending destinations' })
  @Get('trending')
  trending(@Query('limit') limit?: string) {
    return this.getTrending.execute(limit ? parseInt(limit) : 6);
  }

  @ApiOperation({ summary: 'Semantic search destinations' })
  @ApiQuery({ name: 'query', required: true })
  @ApiQuery({ name: 'region', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @Get('search')
  search(@Query('query') query: string, @Query('limit') limit?: string, @Query('region') region?: string) {
    return this.semanticSearch.execute(query, limit ? parseInt(limit) : 6, region);
  }

  @ApiOperation({ summary: 'Similar destinations' })
  @ApiQuery({ name: 'destinationId', required: true })
  @Get('similar')
  similar(@Query('destinationId') id: string, @Query('limit') limit?: string) {
    return this.getSimilar.execute(id, limit ? parseInt(limit) : 4);
  }

  @ApiOperation({ summary: 'Search places' })
  @ApiQuery({ name: 'query', required: true })
  @Get('places')
  places(@Query('query') query: string, @Query('limit') limit?: string) {
    return this.searchPlaces.execute(query, limit ? parseInt(limit) : 10);
  }

  @ApiOperation({ summary: 'Personalized recommendations' })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('personalized')
  personalized(@CurrentUser('id') userId: string) {
    return this.getPersonalized.execute(userId);
  }

  @ApiOperation({ summary: 'AI trip suggestions' })
  @Post('suggest')
  suggest(@Body() dto: any) {
    return this.suggestTrip.execute(dto);
  }
}
