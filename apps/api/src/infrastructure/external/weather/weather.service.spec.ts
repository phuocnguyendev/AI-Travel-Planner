import { BadRequestException } from '@nestjs/common';
import { WeatherService, DayForecast } from './weather.service';
import { RedisService } from '../../cache/redis.service';

/**
 * A no-op RedisService double: every lookup is a miss, so the fetcher always
 * runs (status should be 'live'). It records nothing.
 */
function passthroughRedis(): RedisService {
  return {
    async getOrSetWithMeta<T>(_key: string, ttlSec: number, fn: () => Promise<T>) {
      const value = await fn();
      return { value, hit: false, ttlSec };
    },
  } as unknown as RedisService;
}

/** A RedisService double that serves a fixed cached value with a known TTL. */
function cacheHitRedis<T>(cached: T, ttlSec: number): RedisService {
  return {
    async getOrSetWithMeta() {
      return { value: cached, hit: true, ttlSec };
    },
  } as unknown as RedisService;
}

/** Build a mock Open-Meteo payload for a given timezone/offset and one time row. */
function meteoPayload(opts: {
  timezone: string;
  utc_offset_seconds: number;
  time: string;
  rainProb?: number;
  tempC?: number;
}) {
  return {
    timezone: opts.timezone,
    utc_offset_seconds: opts.utc_offset_seconds,
    hourly: {
      time: [opts.time],
      precipitation_probability: [opts.rainProb ?? 0],
      temperature_2m: [opts.tempC ?? 0],
    },
  };
}

function mockFetchOnce(payload: unknown, ok = true, status = 200) {
  global.fetch = jest.fn().mockResolvedValue({
    ok,
    status,
    json: async () => payload,
  }) as unknown as typeof fetch;
}

describe('WeatherService — global timezone', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    jest.restoreAllMocks();
  });

  // lat/lng are illustrative; Open-Meteo (mocked) is what actually resolves tz.
  const cities = [
    { name: 'Ho Chi Minh City', lat: 10.7626, lng: 106.6602, timezone: 'Asia/Ho_Chi_Minh', utc_offset_seconds: 25200 },
    { name: 'Tokyo', lat: 35.6762, lng: 139.6503, timezone: 'Asia/Tokyo', utc_offset_seconds: 32400 },
    { name: 'Zurich', lat: 47.3769, lng: 8.5417, timezone: 'Europe/Zurich', utc_offset_seconds: 7200 },
    { name: 'New York', lat: 40.7128, lng: -74.006, timezone: 'America/New_York', utc_offset_seconds: -14400 },
  ];

  it.each(cities)('passes through destination IANA timezone + offset for $name', async (c) => {
    mockFetchOnce(meteoPayload({ timezone: c.timezone, utc_offset_seconds: c.utc_offset_seconds, time: '2026-07-01T14:00' }));
    const svc = new WeatherService(passthroughRedis());

    const f = (await svc.getForecast(c.lat, c.lng, '2026-07-01')) as DayForecast;

    expect(f.timezone).toBe(c.timezone);
    expect(f.utcOffsetSeconds).toBe(c.utc_offset_seconds);
    // IANA identifier, not a "UTC+7" style string.
    expect(f.timezone).toMatch(/^[A-Za-z]+\/[A-Za-z_]+/);
    expect(f.timezone).not.toMatch(/UTC[+-]/);
  });

  it('requests timezone=auto and never a hard-coded zone', async () => {
    mockFetchOnce(meteoPayload({ timezone: 'Europe/Zurich', utc_offset_seconds: 7200, time: '2026-07-01T14:00' }));
    const svc = new WeatherService(passthroughRedis());
    await svc.getForecast(47.3769, 8.5417, '2026-07-01');

    const calledUrl = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('timezone=auto');
    expect(calledUrl).not.toMatch(/Asia%2FHo_Chi_Minh|Asia\/Ho_Chi_Minh|UTC/);
  });

  it('reads local hour from the string, independent of the server timezone', async () => {
    // Regardless of process.env.TZ, "14:00" local must yield hour 14.
    mockFetchOnce(meteoPayload({ timezone: 'America/New_York', utc_offset_seconds: -14400, time: '2026-07-01T14:00' }));
    const svc = new WeatherService(passthroughRedis());

    const f = (await svc.getForecast(40.7128, -74.006, '2026-07-01')) as DayForecast;
    expect(f.hourly[0].hour).toBe(14);
    expect(f.hourly[0].time).toBe('2026-07-01T14:00');
  });

  describe('DST-aware offsets (same zone, different dates)', () => {
    it('Europe/Zurich is +7200 in summer and +3600 in winter', async () => {
      const svc = new WeatherService(passthroughRedis());

      mockFetchOnce(meteoPayload({ timezone: 'Europe/Zurich', utc_offset_seconds: 7200, time: '2026-07-01T12:00' }));
      const summer = (await svc.getForecast(47.3769, 8.5417, '2026-07-01')) as DayForecast;
      expect(summer.utcOffsetSeconds).toBe(7200);

      mockFetchOnce(meteoPayload({ timezone: 'Europe/Zurich', utc_offset_seconds: 3600, time: '2026-01-01T12:00' }));
      const winter = (await svc.getForecast(47.3769, 8.5417, '2026-01-01')) as DayForecast;
      expect(winter.utcOffsetSeconds).toBe(3600);
    });

    it('America/New_York is -14400 (EDT) in summer and -18000 (EST) in winter', async () => {
      const svc = new WeatherService(passthroughRedis());

      mockFetchOnce(meteoPayload({ timezone: 'America/New_York', utc_offset_seconds: -14400, time: '2026-07-01T12:00' }));
      const summer = (await svc.getForecast(40.7128, -74.006, '2026-07-01')) as DayForecast;
      expect(summer.utcOffsetSeconds).toBe(-14400);

      mockFetchOnce(meteoPayload({ timezone: 'America/New_York', utc_offset_seconds: -18000, time: '2026-01-01T12:00' }));
      const winter = (await svc.getForecast(40.7128, -74.006, '2026-01-01')) as DayForecast;
      expect(winter.utcOffsetSeconds).toBe(-18000);
    });
  });

  it('defaults timezone/offset to UTC/0 when Open-Meteo omits them', async () => {
    mockFetchOnce({ hourly: { time: ['2026-07-01T00:00'], precipitation_probability: [10], temperature_2m: [20] } });
    const svc = new WeatherService(passthroughRedis());
    const f = (await svc.getForecast(0, 0, '2026-07-01')) as DayForecast;
    expect(f.timezone).toBe('UTC');
    expect(f.utcOffsetSeconds).toBe(0);
  });
});

describe('WeatherService — cache / status', () => {
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; jest.restoreAllMocks(); });

  it('marks fresh fetches as live with a matching expiresAt', async () => {
    mockFetchOnce(meteoPayload({ timezone: 'Asia/Tokyo', utc_offset_seconds: 32400, time: '2026-07-01T09:00' }));
    const svc = new WeatherService(passthroughRedis());
    const f = (await svc.getForecast(35.6762, 139.6503, '2026-07-01')) as DayForecast;

    expect(f.status).toBe('live');
    expect(f.source).toBe('open-meteo');
    expect(new Date(f.expiresAt!).getTime()).toBeGreaterThan(new Date(f.fetchedAt).getTime());
  });

  it('marks cache hits as cached, keeps fetchedAt, and syncs expiresAt to TTL', async () => {
    const cached: DayForecast = {
      timezone: 'Asia/Ho_Chi_Minh',
      utcOffsetSeconds: 25200,
      maxRainProb: 40,
      rainyHours: [],
      hourly: [],
      source: 'open-meteo',
      fetchedAt: '2020-01-01T00:00:00.000Z', // clearly old — must be preserved
      expiresAt: '2020-01-01T00:30:00.000Z',
      status: 'live',
    };
    const svc = new WeatherService(cacheHitRedis(cached, 600));

    const before = Date.now();
    const f = (await svc.getForecast(10.7626, 106.6602, '2026-07-01')) as DayForecast;

    expect(f.status).toBe('cached');
    expect(f.fetchedAt).toBe('2020-01-01T00:00:00.000Z'); // not regenerated
    const expMs = new Date(f.expiresAt!).getTime();
    expect(expMs).toBeGreaterThanOrEqual(before + 600_000 - 2000);
    expect(expMs).toBeLessThanOrEqual(Date.now() + 600_000 + 2000);
    // fetch must not be called on a cache hit
    expect(global.fetch).toBe(realFetch);
  });
});

describe('WeatherService — validation', () => {
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; });

  it('rejects out-of-range coordinates without calling Open-Meteo', async () => {
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;
    const svc = new WeatherService(passthroughRedis());

    await expect(svc.getForecast(91, 0)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.getForecast(0, 181)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.getForecast(Number.NaN, 0)).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects malformed or impossible dates', async () => {
    const svc = new WeatherService(passthroughRedis());
    await expect(svc.getForecast(0, 0, '2026-7-1')).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.getForecast(0, 0, '01/07/2026')).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.getForecast(0, 0, '2026-13-40')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('WeatherService — external API reliability', () => {
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; jest.restoreAllMocks(); });

  it('retries transient 503s then succeeds', async () => {
    const okBody = { ok: true, status: 200, json: async () => meteoPayload({ timezone: 'Europe/Zurich', utc_offset_seconds: 7200, time: '2026-07-01T12:00' }) };
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) })
      .mockResolvedValueOnce(okBody) as unknown as typeof fetch;

    const svc = new WeatherService(passthroughRedis());
    const f = await svc.getForecast(47.3769, 8.5417, '2026-07-01');

    expect(f).not.toBeNull();
    expect((global.fetch as jest.Mock)).toHaveBeenCalledTimes(2);
  });

  it('does NOT retry a 400 and returns null', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({}) }) as unknown as typeof fetch;
    const svc = new WeatherService(passthroughRedis());

    const f = await svc.getForecast(47.3769, 8.5417, '2026-07-01');
    expect(f).toBeNull();
    expect((global.fetch as jest.Mock)).toHaveBeenCalledTimes(1);
  });
});
