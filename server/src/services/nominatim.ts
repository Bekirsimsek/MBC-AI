import { cacheDirectory, cacheKey, readCache, writeCache } from './cache.js';
import { LocationSchema, type Location } from '@urban2053/shared';

const resultSchema = LocationSchema.array();
export type Geocoder = ((query: string) => Promise<Location[] | null>) & { reverse?: (lat: number, lon: number) => Promise<string | null> };

export function createGeocoder(contact: string | undefined, fetcher: typeof fetch = fetch, directory = cacheDirectory, timeoutMs = 10_000) {
  let queue: Promise<unknown> = Promise.resolve();
  let lastStarted = 0;
  /** One request at a time and at most one per second (Nominatim usage policy). */
  function enqueue<T>(run: () => Promise<T>): Promise<T> {
    const task = queue.then(async () => {
      const delay = Math.max(0, 1000 - (Date.now() - lastStarted));
      if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
      lastStarted = Date.now();
      return run();
    });
    queue = task.catch(() => null);
    return task;
  }
  const search = async (query: string): Promise<Location[] | null> => {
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
  /** Short place name ("Kadıköy, İstanbul") for one picked point; cached by the point rounded to ~100 m. */
  const reverse = async (lat: number, lon: number): Promise<string | null> => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const key = 'reverse-' + cacheKey(`${lat.toFixed(3)},${lon.toFixed(3)}`);
    const cached = await readCache(directory, key);
    if (typeof cached === 'string') return cached;
    if (!contact?.trim()) return null;
    return enqueue(async () => {
      try {
        const params = new URLSearchParams({ lat: String(lat), lon: String(lon), format: 'jsonv2', zoom: '14', 'accept-language': 'tr' });
        const response = await fetcher('https://nominatim.openstreetmap.org/reverse?' + params, {
          headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) { await response.body?.cancel(); return null; }
        const data = (await response.json()) as { address?: Record<string, unknown> } | null;
        const label = placeLabel(data?.address);
        if (label) await writeCache(directory, key, label);
        return label;
      } catch { return null; }
    });
  };
  return Object.assign(search, { reverse });
}

/** "Mahalle/semt, ilçe, il" from a Nominatim address block, without street numbers. */
export function placeLabel(address: Record<string, unknown> | undefined): string | null {
  if (!address) return null;
  const pick = (...keys: string[]) => keys.map((k) => address[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
  const parts = [pick('suburb', 'neighbourhood', 'quarter', 'village'), pick('town', 'city_district', 'district', 'county'), pick('province', 'city', 'state')];
  const unique = parts.filter((p, i): p is string => Boolean(p) && parts.indexOf(p) === i);
  return unique.length > 0 ? unique.join(', ') : null;
}
