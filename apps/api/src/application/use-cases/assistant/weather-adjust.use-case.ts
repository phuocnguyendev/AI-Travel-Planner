import { Injectable, BadRequestException } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';
import { WeatherService } from '../../../infrastructure/external/weather/weather.service';

export interface WeatherAdjustInput {
  days: any[];
  lat: number;
  lng: number;
  date?: string;
  place?: string;
}

@Injectable()
export class WeatherAdjustUseCase {
  constructor(private gemini: GeminiService, private weather: WeatherService) {}

  async execute(input: WeatherAdjustInput) {
    if (!input.days?.length) throw new BadRequestException('days is required');
    if (input.lat == null || input.lng == null) throw new BadRequestException('lat/lng required');

    const forecast = await this.weather.getForecast(input.lat, input.lng, input.date);
    if (!forecast) {
      return { adjusted: false, days: input.days, notes: ['Không lấy được dữ liệu thời tiết.'], forecast: null };
    }
    if (forecast.rainyHours.length === 0 || forecast.maxRainProb < 60) {
      return {
        adjusted: false,
        days: input.days,
        notes: [`Không có mưa đáng kể (tối đa ${forecast.maxRainProb}%). Giữ nguyên lịch trình.`],
        forecast: { maxRainProb: forecast.maxRainProb, rainyHours: forecast.rainyHours },
      };
    }

    const result = await this.gemini.weatherAdjust(input.days, forecast.rainyHours, input.place || 'điểm đến');
    return {
      adjusted: true,
      days: result.days || input.days,
      notes: result.notes || [],
      forecast: { maxRainProb: forecast.maxRainProb, rainyHours: forecast.rainyHours },
    };
  }
}
