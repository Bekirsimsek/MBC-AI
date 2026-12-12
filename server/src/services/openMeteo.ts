import { OpenMeteoDailySchema, summarizeClimate, type ClimateSummary, type Location } from '@urban2053/shared';
import { cacheDirectory, readCache, writeCache } from './cache.js';

export function climatePeriod(now: Date = new Date()) {
  const year = now.getUTCFullYear();
  return { start: (year - 10) + '-01-01', end: (year - 1) + '-12-31' };
}
export function createClimateService(fetcher: typeof fetch = fetch, directory = cacheDirectory, clock = () => new Date(), timeoutMs = 15_000) {
  return async (location: Location): Promise<ClimateSummary | null> => {
    const period = climatePeriod(clock());
    const lat = location.lat.toFixed(2), lon = location.lon.toFixed(2);
    const key = 'climate-' + lat + '-' + lon + '-' + period.end;
    const cached = OpenMeteoDailySchema.safeParse(await readCache(directory, key));
    if (cached.success && cached.data.time.length > 0) return summarizeClimate(cached.data, period);
    try {
      const query = new URLSearchParams({
        latitude: lat, longitude: lon, start_date: period.start, end_date: period.end,
        daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration',
        models: 'era5', timezone: 'auto',
      });
      const response = await fetcher('https://archive-api.open-meteo.com/v1/archive?' + query, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) { await response.body?.cancel(); return null; }
      const body = await response.json() as { daily?: unknown };
      const parsed = OpenMeteoDailySchema.safeParse(body.daily);
      if (!parsed.success || parsed.data.time.length === 0) return null;
      await writeCache(directory, key, parsed.data);
      return summarizeClimate(parsed.data, period);
    } catch { return null; }
  };
}
