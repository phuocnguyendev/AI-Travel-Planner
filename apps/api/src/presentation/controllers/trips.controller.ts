import { Controller, Get, Post, Put, Patch, Delete, Body, Param, UseGuards, Inject } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CreateTripUseCase } from '../../application/use-cases/trips/create-trip.use-case';
import { GetTripsUseCase } from '../../application/use-cases/trips/get-trips.use-case';
import { GetTripUseCase } from '../../application/use-cases/trips/get-trip.use-case';
import { UpdateTripUseCase } from '../../application/use-cases/trips/update-trip.use-case';
import { DeleteTripUseCase } from '../../application/use-cases/trips/delete-trip.use-case';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { ITripRepository, TRIP_REPOSITORY } from '../../domain/repositories/trip.repository.interface';
import { CreateTripDto } from '../dto/trips/create-trip.dto';
import { UpdateTripDto } from '../dto/trips/update-trip.dto';
import { SaveItineraryDto } from '../dto/trips/save-itinerary.dto';
import { SaveItineraryUseCase } from '../../application/use-cases/trips/save-itinerary.use-case';
import { ItineraryVersionsUseCase } from '../../application/use-cases/trips/itinerary-versions.use-case';
import { ShareTripUseCase } from '../../application/use-cases/trips/share-trip.use-case';
import { SetTripCitiesUseCase } from '../../application/use-cases/trips/set-cities.use-case';
import { ProposalsUseCase } from '../../application/use-cases/trips/proposals.use-case';
import { CurrencyService } from '../../infrastructure/external/currency/currency.service';
import { Query } from '@nestjs/common';

@ApiTags('Trips')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('trips')
export class TripsController {
  constructor(
    private createTripUseCase: CreateTripUseCase,
    private getTripsUseCase: GetTripsUseCase,
    private getTripUseCase: GetTripUseCase,
    private updateTripUseCase: UpdateTripUseCase,
    private deleteTripUseCase: DeleteTripUseCase,
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
    private saveItineraryUseCase: SaveItineraryUseCase,
    private versionsUseCase: ItineraryVersionsUseCase,
    private shareTripUseCase: ShareTripUseCase,
    private setCitiesUseCase: SetTripCitiesUseCase,
    private proposalsUseCase: ProposalsUseCase,
    private currency: CurrencyService,
  ) {}

  @ApiOperation({ summary: 'Convert a trip budget to another currency (with freshness metadata)' })
  @Get(':id/budget/convert')
  async convertBudget(@CurrentUser('id') userId: string, @Param('id') tripId: string, @Query('to') to = 'USD') {
    const trip: any = await this.getTripUseCase.execute(tripId, userId);
    if (!trip.budget) return { budget: 0, currency: trip.currency || 'VND' };
    const conv = await this.currency.convert(trip.budget, trip.currency || 'VND', to);
    return { budget: trip.budget, currency: trip.currency || 'VND', to, ...conv };
  }

  @ApiOperation({ summary: 'Propose an itinerary change (awaits approval)' })
  @Post(':id/proposals')
  createProposal(@CurrentUser('id') userId: string, @Param('id') tripId: string, @Body() dto: { after: any[]; reason?: string; createdBy?: string }) {
    return this.proposalsUseCase.create(tripId, userId, dto);
  }

  @ApiOperation({ summary: 'List itinerary change proposals' })
  @Get(':id/proposals')
  listProposals(@CurrentUser('id') userId: string, @Param('id') tripId: string) {
    return this.proposalsUseCase.list(tripId, userId);
  }

  @ApiOperation({ summary: 'Approve a proposal (apply + new version)' })
  @Post(':id/proposals/:pid/approve')
  approveProposal(@CurrentUser('id') userId: string, @Param('id') tripId: string, @Param('pid') pid: string) {
    return this.proposalsUseCase.approve(tripId, userId, pid);
  }

  @ApiOperation({ summary: 'Reject a proposal' })
  @Post(':id/proposals/:pid/reject')
  rejectProposal(@CurrentUser('id') userId: string, @Param('id') tripId: string, @Param('pid') pid: string) {
    return this.proposalsUseCase.reject(tripId, userId, pid);
  }

  @ApiOperation({ summary: 'Set the cities of a multi-city trip (ordered)' })
  @Put(':id/cities')
  setCities(@CurrentUser('id') userId: string, @Param('id') tripId: string, @Body('cities') cities: any[]) {
    return this.setCitiesUseCase.execute(tripId, userId, cities);
  }

  @ApiOperation({ summary: 'Create a new trip' })
  @Post()
  create(@CurrentUser('id') userId: string, @Body() dto: CreateTripDto) {
    return this.createTripUseCase.execute(userId, dto);
  }

  @ApiOperation({ summary: 'Get all trips for current user' })
  @Get()
  findAll(@CurrentUser('id') userId: string) {
    return this.getTripsUseCase.execute(userId);
  }

  @ApiOperation({ summary: 'Get a trip by ID' })
  @Get(':id')
  findOne(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.getTripUseCase.execute(id, userId);
  }

  @ApiOperation({ summary: 'Update a trip' })
  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() dto: UpdateTripDto) {
    return this.updateTripUseCase.execute(id, userId, dto);
  }

  @ApiOperation({ summary: 'Delete a trip' })
  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.deleteTripUseCase.execute(id, userId);
  }

  @ApiOperation({ summary: 'Save itinerary for a trip (also snapshots a version)' })
  @Post(':id/itinerary')
  saveItinerary(
    @CurrentUser('id') userId: string,
    @Param('id') tripId: string,
    @Body() dto: SaveItineraryDto,
  ) {
    return this.saveItineraryUseCase.execute(tripId, userId, dto.itineraries, (dto as any).label);
  }

  @ApiOperation({ summary: 'List saved itinerary versions' })
  @Get(':id/itinerary/versions')
  listVersions(@CurrentUser('id') userId: string, @Param('id') tripId: string) {
    return this.versionsUseCase.list(tripId, userId);
  }

  @ApiOperation({ summary: 'Restore a saved itinerary version' })
  @Post(':id/itinerary/versions/:versionId/restore')
  restoreVersion(
    @CurrentUser('id') userId: string,
    @Param('id') tripId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.versionsUseCase.restore(tripId, userId, versionId);
  }

  @ApiOperation({ summary: 'Create/get a public share link for a trip' })
  @Post(':id/share')
  share(@CurrentUser('id') userId: string, @Param('id') tripId: string) {
    return this.shareTripUseCase.execute(tripId, userId);
  }
}
