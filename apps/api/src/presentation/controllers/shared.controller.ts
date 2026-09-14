import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { GetSharedTripUseCase } from '../../application/use-cases/trips/share-trip.use-case';

@ApiTags('Shared')
@Controller('shared')
export class SharedController {
  constructor(private getSharedTrip: GetSharedTripUseCase) {}

  @ApiOperation({ summary: 'Public read-only view of a shared trip (no auth)' })
  @Get(':shareId')
  get(@Param('shareId') shareId: string) {
    return this.getSharedTrip.execute(shareId);
  }
}
