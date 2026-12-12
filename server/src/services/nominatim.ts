import { cacheDirectory, cacheKey, readCache, writeCache } from './cache.js';
import { LocationSchema, type Location } from '@urban2053/shared';

const resultSchema = LocationSchema.array();
export function createGeocoder(contact: string | undefined, fetcher: typeof fetch = fetch, directory = cacheDirectory, timeoutMs = 10_000) {
  let queue: Promise<unknown> = Promise.resolve();
  let lastStarted = 0;
  return async (query: string): Promise<Location[] | null> => {
    const key = 'geocode-' + cacheKey(query.trim().toLocaleLowerCase('tr'));
    const cached = resultSchema.safeParse(await readCache(directory, key));
    if (cached.success) return cached.data;
    if (!contact?.trim()) return null;
    const task = queue.then(async () => {
      const again = resultSchema.safeParse(await readCache(directory, key));
      if (again.success) return again.data;
      const delay = Math.max(0, 1000 - (Date.now() - lastStarted));
      if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
      lastStarted = Date.now();
      try {
        const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '5', 'accept-language': 'tr' });
        const response = await fetcher('https://nominatim.openstreetmap.org/search?' + params, {
          headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) { await response.body?.cancel(); return null; }
        const data: unknown = await response.json();
        if (!Array.isArray(data)) return null;
        const results: Location[] = [];
        for (const item of data) {
          if (!item || typeof item.display_name !== 'string' ||
            typeof item.lat !== 'string' || !item.lat.trim() ||
            typeof item.lon !== 'string' || !item.lon.trim()) return null;
          const parsed = LocationSchema.safeParse({ label: item.display_name, lat: Number(item.lat), lon: Number(item.lon) });
          if (!parsed.success) return null;
          results.push(parsed.data);
        }
        await writeCache(directory, key, results);
        return results;
      } catch { return null; }
    });
    queue = task.catch(() => null);
    return task;
  };
}
