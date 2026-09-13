import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Response } from 'express';
import { MetricsService } from '../../infrastructure/observability/metrics.service';

@ApiTags('Observability')
@Controller('metrics')
export class MetricsController {
  constructor(private metrics: MetricsService) {}

  @ApiOperation({ summary: 'Prometheus metrics (text exposition format)' })
  @Get()
  async scrape(@Res() res: Response) {
    res.setHeader('Content-Type', this.metrics.contentType());
    res.send(await this.metrics.metrics());
  }
}
