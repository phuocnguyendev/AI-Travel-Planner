import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, Inject } from '@nestjs/common';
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
  ) {}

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

  @ApiOperation({ summary: 'Save itinerary for a trip' })
  @Post(':id/itinerary')
  async saveItinerary(
    @CurrentUser('id') userId: string,
    @Param('id') tripId: string,
    @Body() dto: SaveItineraryDto,
  ) {
    // Enforce ownership before mutating the trip's itinerary (throws 404/403)
    await this.getTripUseCase.execute(tripId, userId);
    return this.tripRepo.saveItineraries(tripId, dto.itineraries);
  }
}
