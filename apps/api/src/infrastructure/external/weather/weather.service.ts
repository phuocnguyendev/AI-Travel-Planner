import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../cache/redis.service';

export interface HourlyForecast {
  time: string;
  hour: number;
  rainProb: number;
  tempC: number;
}

export interface DayForecast {
  maxRainProb: number;
  rainyHours: number[]; // hours (0-23) with rain probability >= 60
  hourly: HourlyForecast[];
  // Data-freshness metadata (P0 + R5).
  source: string;
  fetchedAt: string;
  expiresAt?: string;
  status: 'live' | 'cached' | 'estimated' | 'unknown';
}

/**
 * Fetches forecasts from Open-Meteo (free, no API key) using the global fetch
 * available on Node 20+.
 */
@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);

  constructor(private redis: RedisService) {}

  async getForecast(lat: number, lng: number, date?: string): Promise<DayForecast | null> {
    const key = `weather:${lat.toFixed(2)}:${lng.toFixed(2)}:${date || 'today'}`;
    return this.redis.getOrSet(key, 1800, () => this.fetchForecast(lat, lng, date));
  }

  private async fetchForecast(lat: number, lng: number, date?: string): Promise<DayForecast | null> {
    try {
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lng),
        hourly: 'precipitation_probability,temperature_2m',
        timezone: 'auto',
      });
      if (date) {
        params.set('start_date', date);
        params.set('end_date', date);
      } else {
        params.set('forecast_days', '1');
      }
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
      if (!res.ok) throw new Error(`open-meteo ${res.status}`);
      const data: any = await res.json();

      const times: string[] = data.hourly?.time || [];
      const probs: number[] = data.hourly?.precipitation_probability || [];
      const temps: number[] = data.hourly?.temperature_2m || [];

      const hourly: HourlyForecast[] = times.map((t, i) => ({
        time: t,
        hour: new Date(t).getHours(),
        rainProb: probs[i] ?? 0,
        tempC: temps[i] ?? 0,
      }));

      const maxRainProb = hourly.reduce((m, h) => Math.max(m, h.rainProb), 0);
      const rainyHours = hourly.filter((h) => h.rainProb >= 60).map((h) => h.hour);

      return {
        maxRainProb,
        rainyHours: [...new Set(rainyHours)],
        hourly,
        source: 'open-meteo',
        fetchedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 1800_000).toISOString(),
        status: 'live',
      };
    } catch (e) {
      this.logger.warn(`Weather fetch failed: ${(e as Error).message}`);
      return null;
    }
  }
}
