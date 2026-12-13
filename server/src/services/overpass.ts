import type { LineString, Position } from '@urban2053/shared';
import { expandBBox, ROAD_WIDTH_SEARCH_M } from '@urban2053/shared';
import type { OverpassPost } from './overpassTransport.js';
import { cacheDirectory, cacheKey, readCache, writeCache } from './cache.js';

export const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
// Canonical endpoint published by the operator (https://overpass.private.coffee/).
const ROAD_OVERPASS_MIRROR = 'https://overpass.private.coffee/api/interpreter';
// https://ovp.dresel.systems/ serves the Geofabrik Europe extract, including Turkey.
export const EUROPE_OVERPASS_URL = 'https://ovp.dresel.systems/api/interpreter';

function roadProviders(street: LineString, url: string, fallbackUrls?: readonly string[]): string[] {
  if (fallbackUrls) return [...new Set([url, ...fallbackUrls])].slice(0, 2);
  if (url !== DEFAULT_OVERPASS_URL) return [url];
  return publicOverpassProviders(street.coordinates);
}

export function publicOverpassProviders(points: Position[]): string[] {
  // A routing hint, not a country boundary. Retain global providers elsewhere.
  const nearTurkey = points.every(([lon, lat]) => lon >= 25.5 && lon <= 45 && lat >= 35.7 && lat <= 42.2);
  return [nearTurkey ? EUROPE_OVERPASS_URL : ROAD_OVERPASS_MIRROR, DEFAULT_OVERPASS_URL];
}

export interface StreetMapData { buildings: Position[][]; highways: { tags: Record<string, string>; coordinates: Position[] }[] }
export type BuildingSource = (street: LineString) => Promise<StreetMapData | null>;

/** Overpass query for building outlines within the search distance of the drawn street line (one request). */
export function buildingQuery(street: LineString, timeoutSeconds = 20): string {
  const points = street.coordinates.map(([lon, lat]) => `${lat.toFixed(6)},${lon.toFixed(6)}`).join(',');
  const lons = street.coordinates.map(p => p[0]), lats = street.coordinates.map(p => p[1]);
  const bbox = expandBBox({ south: Math.min(...lats), west: Math.min(...lons), north: Math.max(...lats), east: Math.max(...lons) }, ROAD_WIDTH_SEARCH_M + 5);
  // Bbox is cheaper than around for building candidates. Keep the tight highway corridor:
  // the shared street matcher assumes nearby highway candidates. No geometry is clipped.
  // For dateline/polar edge cases, retain the original corridor query.
  const ordinary = bbox.north < 90 && bbox.south > -90 && bbox.west >= -180 && bbox.east <= 180 && bbox.east - bbox.west < 0.1;
  const buildingFilter = ordinary ? [bbox.south, bbox.west, bbox.north, bbox.east].map(v => v.toFixed(6)).join(',') : `around:${ROAD_WIDTH_SEARCH_M + 5},${points}`;
  return `[out:json][timeout:${timeoutSeconds}];(way["building"](${buildingFilter});way["highway"](around:8,${points}););out tags geom qt;`;
}

type OverpassWay = { type?: string; tags?: Record<string, unknown>; geometry?: { lat?: unknown; lon?: unknown }[] };
function wayCoordinates(el: OverpassWay): Position[] {
  return Array.isArray(el.geometry) ? el.geometry
    .filter((g) => typeof g?.lat === 'number' && typeof g?.lon === 'number')
    .map((g) => [g.lon as number, g.lat as number] as Position) : [];
}

/** Building outer rings and nearby street ways (with their tags) from an Overpass `out tags geom` answer. */
export function parseStreetMapData(data: unknown): StreetMapData {
  const elements = (data as { elements?: unknown })?.elements;
  const result: StreetMapData = { buildings: [], highways: [] };
  if (!Array.isArray(elements)) return result;
  for (const el of elements as OverpassWay[]) {
    if (el?.type !== 'way') continue;
    const coordinates = wayCoordinates(el);
    const tags = Object.fromEntries(Object.entries(el.tags ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string'));
    if (tags.building && coordinates.length >= 4) result.buildings.push(coordinates);
    else if (tags.highway && coordinates.length >= 2) result.highways.push({ tags, coordinates });
  }
  return result;
}

interface BuildingSourceOptions {
  fallbackUrls?: readonly string[];
  log?: (message: string) => void;
}

/**
 * One request at a time, at least one second between starts, at most two attempts per cache miss.
 * The default public endpoint has one public mirror; explicit custom endpoints never fall back
 * unless configured by the caller. No partial or malformed answers are cached.
 */
export function createBuildingSource(contact: string, url = DEFAULT_OVERPASS_URL, fetcher: OverpassPost = fetch, directory = cacheDirectory, timeoutMs = 45_000, options: BuildingSourceOptions = {}): BuildingSource {
  const log = options.log ?? ((message: string) => console.warn(message));
  let queue: Promise<unknown> = Promise.resolve();
  let lastStarted = 0;
  return async (street) => {
    const urls = roadProviders(street, url, options.fallbackUrls);
    const key = 'street-map-v4-' + cacheKey(JSON.stringify([urls, buildingQuery(street)]));
    const task = queue.then(async () => {
      const cached = (await readCache(directory, key)) as StreetMapData | null;
      if (cached && Array.isArray(cached.buildings) && Array.isArray(cached.highways)) return cached;
      const deadline = Date.now() + timeoutMs;
      for (const [index, target] of urls.entries()) {
        const delay = Math.max(0, 1000 - (Date.now() - lastStarted));
        if (Date.now() + delay >= deadline) break;
        if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;
        const attemptMs = Math.min(remaining, urls.length > 1 && index === 0 ? Math.max(1, Math.floor(timeoutMs / 2)) : remaining);
        const querySeconds = Math.max(1, Math.min(20, Math.floor(attemptMs / 1000) - 2));
        lastStarted = Date.now();
        const provider = [EUROPE_OVERPASS_URL, ROAD_OVERPASS_MIRROR, DEFAULT_OVERPASS_URL].includes(target)
          ? new URL(target).hostname : 'custom';
        const label = `[road-width] Overpass ${provider} attempt ${index + 1}/${urls.length}`;
        let status: number | undefined;
        const report = (result: string) => log(`${label}: ${status ? 'HTTP ' + status : 'no HTTP response'} ${result} (${Date.now() - lastStarted} ms)`);
        log(`${label}: starting (${attemptMs} ms budget)`);
        try {
          const response = await fetcher(target, {
            method: 'POST',
            headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')', Referer: contact, Accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ data: buildingQuery(street, querySeconds) }).toString(),
            signal: AbortSignal.timeout(attemptMs),
          });
          status = response.status;
          if (!response.ok) {
            report('request failed');
            await response.body?.cancel();
            // Do not retry a malformed query or explicit authorization denial.
            if ([400, 401, 403].includes(response.status)) return null;
            continue;
          }
          if (response.headers.get('content-type')?.toLowerCase().startsWith('text/html')) {
            report('unexpected HTML');
            await response.body?.cancel();
            continue;
          }
          const body = await response.json() as { elements?: unknown; remark?: unknown } | null;
          if (!Array.isArray(body?.elements) || (typeof body?.remark === 'string' && body.remark.trim())) {
            report('invalid or incomplete Overpass response');
            continue;
          }
          // The regional extract may end inside our routing box. Only a global
          // response can confirm there is no data there.
          if (target === EUROPE_OVERPASS_URL && !body.elements.length && urls[index + 1]) {
            report('empty regional extract');
            continue;
          }
          const data = parseStreetMapData(body);
          await writeCache(directory, key, data);
          report(`OK (${data.buildings.length} buildings, ${data.highways.length} highways)`);
          return data;
        } catch (error) {
          // Log only the error category and safe DNS/socket code, not URLs, request bodies or coordinates.
          const cause = error instanceof Error ? error.cause ?? error : null;
          const code = typeof cause === 'object' && cause !== null && 'code' in cause ? cause.code : null;
          const safeCode = typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code) ? ` (${code})` : '';
          const category = error instanceof Error && ['TimeoutError', 'AbortError', 'TypeError', 'SyntaxError'].includes(error.name) ? error.name : 'request error';
          report(`${category}${safeCode}`);
        }
      }
      log('[road-width] Harita verisi alınamadı; genişlik bilinmiyor.');
      return null;
    });
    queue = task.catch(() => null);
    return task;
  };
}
