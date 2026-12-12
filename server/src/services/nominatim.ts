import { cacheDirectory, cacheKey, readCache, writeCache } from './cache.js';
import { guessStreetUse, LocationSchema, type Location, type StreetUse } from '@urban2053/shared';

const resultSchema = LocationSchema.array();

const ABBREVIATIONS: [RegExp, string][] = [
  [/(^|[\s,])(cd|cad|cadd)\.?(?=$|[\s,])/giu, '$1Cadde'],
  [/(^|[\s,])(sk|sok|sokak)\.?(?=$|[\s,])/giu, '$1Sokak'],
  [/(^|[\s,])(mah|mh|mahalle)\.?(?=$|[\s,])/giu, '$1Mahallesi'],
  [/(^|[\s,])(blv|bulv)\.?(?=$|[\s,])/giu, '$1Bulvarı'],
];

/** Turkish address clean-up before the search: "917.cadde" → "917. Cadde", "yeşilevler mah." → "yeşilevler Mahallesi". */
export function normalizeAddressQuery(query: string): string {
  let q = query.trim().replace(/\s+/g, ' ');
  q = q.replace(/(\d+)\s*\.\s*(?=\p{L})/gu, '$1. ');
  for (const [pattern, full] of ABBREVIATIONS) q = q.replace(pattern, full);
  return q.replace(/(\d+\.) (cadde|sokak|bulvarı|sokağı)/giu, (_m, n: string, word: string) => `${n} ${word[0]!.toLocaleUpperCase('tr')}${word.slice(1)}`);
}

/** Numbers of numbered streets in the query ("917. Cadde" → ["917"]). */
export function numberedStreets(query: string): string[] {
  return [...normalizeAddressQuery(query).matchAll(/(\d+)\. (?:Cadde|Sokak|Bulvarı|Sokağı)/gu)].map((m) => m[1]!);
}

/**
 * Keeps only results that contain every numbered street the user typed. Nominatim otherwise returns
 * nearby streets with other numbers (521. Cadde for 917. Cadde); an empty list is more honest.
 */
export function filterExactStreets(query: string, results: Location[]): Location[] {
  const numbers = numberedStreets(query);
  if (numbers.length === 0) return results;
  return results.filter((r) => numbers.every((n) => new RegExp(`(^|\\D)${n}\\. `).test(r.label ?? '')));
}
export type ReverseDetail = 'place' | 'street';
export type StreetInfo = { label: string | null; street_use: StreetUse | null; street_use_evidence: string | null };
export type Geocoder = ((query: string) => Promise<Location[] | null>) & {
  reverse?: (lat: number, lon: number, detail?: ReverseDetail) => Promise<string | null>;
  streetInfo?: (lat: number, lon: number) => Promise<StreetInfo | null>;
};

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
  const search = async (rawQuery: string): Promise<Location[] | null> => {
    const query = normalizeAddressQuery(rawQuery);
    const key = 'geocode-v2-' + cacheKey(query.toLocaleLowerCase('tr'));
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
        // Türkiye only: the app's climate, catalog and rules are for Turkish cities.
        const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '10', countrycodes: 'tr', 'accept-language': 'tr' });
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
        const exact = filterExactStreets(query, results).slice(0, 5);
        await writeCache(directory, key, exact);
        return exact;
      } catch { return null; }
    });
    queue = task.catch(() => null);
    return task;
  };
  /**
   * Name for one picked point. "place": "Moda, Kadıköy, İstanbul", cached by the point rounded to ~100 m.
   * "street": "Bahariye Caddesi, Moda Mahallesi, Kadıköy, İstanbul", cached to ~10 m.
   */
  const reverse = async (lat: number, lon: number, detail: ReverseDetail = 'place'): Promise<string | null> => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const street = detail === 'street';
    const digits = street ? 4 : 3;
    const key = (street ? 'reverse-street-' : 'reverse-') + cacheKey(`${lat.toFixed(digits)},${lon.toFixed(digits)}`);
    const cached = await readCache(directory, key);
    if (typeof cached === 'string') return cached;
    if (!contact?.trim()) return null;
    return enqueue(async () => {
      try {
        const params = new URLSearchParams({ lat: String(lat), lon: String(lon), format: 'jsonv2', zoom: street ? '17' : '14', 'accept-language': 'tr' });
        const response = await fetcher('https://nominatim.openstreetmap.org/reverse?' + params, {
          headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) { await response.body?.cancel(); return null; }
        const data = (await response.json()) as { address?: Record<string, unknown> } | null;
        const label = street ? streetLabel(data?.address) : placeLabel(data?.address);
        if (label) await writeCache(directory, key, label);
        return label;
      } catch { return null; }
    });
  };
  /**
   * One request for a map click: the street name for the search box and a guess of the street's use from the
   * building or place at that point (zoom 18). Cached to ~10 m.
   */
  const streetInfo = async (lat: number, lon: number): Promise<StreetInfo | null> => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const key = 'street-info-' + cacheKey(`${lat.toFixed(4)},${lon.toFixed(4)}`);
    const cached = (await readCache(directory, key)) as StreetInfo | null;
    if (cached && typeof cached === 'object' && 'street_use' in cached) return cached;
    if (!contact?.trim()) return null;
    return enqueue(async () => {
      try {
        const params = new URLSearchParams({ lat: String(lat), lon: String(lon), format: 'jsonv2', zoom: '18', addressdetails: '1', 'accept-language': 'tr' });
        const response = await fetcher('https://nominatim.openstreetmap.org/reverse?' + params, {
          headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) { await response.body?.cancel(); return null; }
        const data = (await response.json()) as { category?: string; type?: string; address?: Record<string, unknown> } | null;
        if (!data) return null;
        const guess = guessStreetUse(data.category, data.type, data.address);
        const info: StreetInfo = { label: streetLabel(data.address), street_use: guess.use, street_use_evidence: guess.evidence };
        await writeCache(directory, key, info);
        return info;
      } catch { return null; }
    });
  };
  return Object.assign(search, { reverse, streetInfo });
}

/** "Cadde, mahalle, ilçe, il" for the search box after a map click; no house numbers. */
export function streetLabel(address: Record<string, unknown> | undefined): string | null {
  if (!address) return null;
  const pick = (...keys: string[]) => keys.map((k) => address[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
  const parts = [pick('road', 'pedestrian', 'footway'), pick('suburb', 'neighbourhood', 'quarter', 'village'), pick('town', 'city_district', 'district', 'county'), pick('province', 'city', 'state')];
  const unique = parts.filter((p, i): p is string => Boolean(p) && parts.indexOf(p) === i);
  return unique.length > 0 ? unique.join(', ') : null;
}

/** "Mahalle/semt, ilçe, il" from a Nominatim address block, without street numbers. */
export function placeLabel(address: Record<string, unknown> | undefined): string | null {
  if (!address) return null;
  const pick = (...keys: string[]) => keys.map((k) => address[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '');
  const parts = [pick('suburb', 'neighbourhood', 'quarter', 'village'), pick('town', 'city_district', 'district', 'county'), pick('province', 'city', 'state')];
  const unique = parts.filter((p, i): p is string => Boolean(p) && parts.indexOf(p) === i);
  return unique.length > 0 ? unique.join(', ') : null;
}
