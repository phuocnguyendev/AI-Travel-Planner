import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { RedisService } from "../../cache/redis.service";

export interface HourlyForecast {
  /** Local wall-clock time at the destination, e.g. "2026-09-21T14:00". */
  time: string;
  /** Local hour (0-23) at the destination, taken verbatim from `time`. */
  hour: number;
  rainProb: number;
  tempC: number;
}

export interface DayForecast {
  timezone: string;
  utcOffsetSeconds: number;
  maxRainProb: number;
  rainyHours: number[]; // hours (0-23, destination-local) with rain probability >= 60
  hourly: HourlyForecast[];

  // Data-freshness metadata (P0 + R5).
  source: string;
  /** When Open-Meteo was actually called (preserved across cache reads). */
  fetchedAt: string;
  /** When this cache entry expires, synced to the real Redis TTL. */
  expiresAt?: string;
  status: "live" | "cached" | "estimated" | "unknown";
}

/** Minimal shape of the Open-Meteo `/v1/forecast` response we depend on. */
interface OpenMeteoResponse {
  timezone?: string;
  utc_offset_seconds?: number;
  hourly?: {
    time?: string[];
    precipitation_probability?: number[];
    temperature_2m?: number[];
  };
}

/** Marks an error as worth retrying (transient upstream / network condition). */
class TransientWeatherError extends Error {}

/**
 * Fetches forecasts from Open-Meteo (free, no API key) using the global fetch
 * available on Node 20+.
 *
 */
@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);

  private static readonly TTL_SECONDS = 1800;
  private static readonly REQUEST_TIMEOUT_MS = 8000;
  private static readonly MAX_ATTEMPTS = 3;
  private static readonly RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

  constructor(private redis: RedisService) {}

  async getForecast(
    lat: number,
    lng: number,
    date?: string,
  ): Promise<DayForecast | null> {
    this.assertValidCoordinates(lat, lng);
    const normalizedDate = this.normalizeDate(date);

    // Higher precision (4 dp ≈ 11 m) so nearby-but-distinct locations do not
    // collapse into one cache entry. Date stays in the key.
    const key = `weather:${lat.toFixed(4)}:${lng.toFixed(4)}:${normalizedDate ?? "today"}`;

    const { value, hit, ttlSec } =
      await this.redis.getOrSetWithMeta<DayForecast | null>(
        key,
        WeatherService.TTL_SECONDS,
        () => this.fetchForecast(lat, lng, normalizedDate),
      );

    if (!value) return null;

    if (hit) {
      // Served from Redis: reflect that in status and re-derive expiresAt from
      // the real remaining TTL, but keep the original fetchedAt.
      return {
        ...value,
        status: "cached",
        expiresAt:
          ttlSec > 0
            ? new Date(Date.now() + ttlSec * 1000).toISOString()
            : value.expiresAt,
      };
    }

    return value;
  }

  private async fetchForecast(
    lat: number,
    lng: number,
    date?: string,
  ): Promise<DayForecast | null> {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
      hourly: "precipitation_probability,temperature_2m",
      timezone: "auto", // Open-Meteo resolves the destination timezone from lat/lng.
    });
    if (date) {
      params.set("start_date", date);
      params.set("end_date", date);
    } else {
      params.set("forecast_days", "1");
    }
    const url = `https://api.open-meteo.com/v1/forecast?${params}`;

    let lastError: unknown;
    for (let attempt = 1; attempt <= WeatherService.MAX_ATTEMPTS; attempt++) {
      try {
        const data = await this.requestOpenMeteo(url);
        return this.mapResponse(data);
      } catch (e) {
        lastError = e;
        if (!(e instanceof TransientWeatherError)) break; // 4xx (e.g. 400): do not retry.
        if (attempt < WeatherService.MAX_ATTEMPTS) {
          await this.delay(200 * attempt); // simple linear backoff: 200ms, 400ms
        }
      }
    }

    this.logger.warn(
      `Weather fetch failed: ${(lastError as Error)?.message ?? "unknown error"}`,
    );
    return null;
  }

  /** Performs a single Open-Meteo call with a timeout. Throws on failure. */
  private async requestOpenMeteo(url: string): Promise<OpenMeteoResponse> {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      WeatherService.REQUEST_TIMEOUT_MS,
    );
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        if (WeatherService.RETRYABLE_STATUS.has(res.status)) {
          throw new TransientWeatherError(`open-meteo ${res.status}`);
        }
        throw new Error(`open-meteo ${res.status}`);
      }
      return (await res.json()) as OpenMeteoResponse;
    } catch (e) {
      // Aborts (timeout) and network errors are transient; rethrow as such.
      if (e instanceof TransientWeatherError) throw e;
      if (e instanceof Error && e.name === "AbortError") {
        throw new TransientWeatherError(
          `open-meteo timeout after ${WeatherService.REQUEST_TIMEOUT_MS}ms`,
        );
      }
      if (e instanceof TypeError) {
        throw new TransientWeatherError(
          `open-meteo network error: ${e.message}`,
        );
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  private mapResponse(data: OpenMeteoResponse): DayForecast {
    const times = data.hourly?.time ?? [];
    const probs = data.hourly?.precipitation_probability ?? [];
    const temps = data.hourly?.temperature_2m ?? [];

    const hourly: HourlyForecast[] = times.map((t, i) => ({
      time: t,
      // `t` is already destination-local wall-clock time (e.g. "2026-09-21T14:00").
      // Read the hour straight from the string — do NOT reparse via `new Date()`,
      // which would reinterpret it in the server's timezone.
      hour: Number(t.slice(11, 13)),
      rainProb: probs[i] ?? 0,
      tempC: temps[i] ?? 0,
    }));

    const maxRainProb = hourly.reduce((m, h) => Math.max(m, h.rainProb), 0);
    const rainyHours = hourly
      .filter((h) => h.rainProb >= 60)
      .map((h) => h.hour);

    const now = Date.now();
    return {
      timezone: data.timezone ?? "UTC",
      utcOffsetSeconds: data.utc_offset_seconds ?? 0,
      maxRainProb,
      rainyHours: [...new Set(rainyHours)],
      hourly,
      source: "open-meteo",
      fetchedAt: new Date(now).toISOString(),
      expiresAt: new Date(
        now + WeatherService.TTL_SECONDS * 1000,
      ).toISOString(),
      status: "live",
    };
  }

  private assertValidCoordinates(lat: number, lng: number): void {
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      throw new BadRequestException(
        `Invalid latitude: ${lat} (expected -90..90)`,
      );
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw new BadRequestException(
        `Invalid longitude: ${lng} (expected -180..180)`,
      );
    }
  }

  /** Validates an optional YYYY-MM-DD date; returns it unchanged or undefined. */
  private normalizeDate(date?: string): string | undefined {
    if (date === undefined || date === null || date === "") return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException(
        `Invalid date "${date}": expected format YYYY-MM-DD`,
      );
    }
    const [y, m, d] = date.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d
    ) {
      throw new BadRequestException(
        `Invalid date "${date}": not a real calendar date`,
      );
    }
    return date;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
