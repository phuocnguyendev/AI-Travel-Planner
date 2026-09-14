import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { TransportService } from '../../infrastructure/external/transport/transport.service';

@ApiTags('Transport')
@Controller('transport')
export class TransportController {
  constructor(private transport: TransportService) {}

  @ApiOperation({ summary: 'Estimate transport options between two points (estimated prices, booking deep-links)' })
  @Get('options')
  options(
    @Query('fromLat') fromLat: string,
    @Query('fromLng') fromLng: string,
    @Query('toLat') toLat: string,
    @Query('toLng') toLng: string,
    @Query('fromName') fromName?: string,
    @Query('toName') toName?: string,
  ) {
    return this.transport.options(
      { lat: Number(fromLat), lng: Number(fromLng), name: fromName },
      { lat: Number(toLat), lng: Number(toLng), name: toName },
    );
  }
}
