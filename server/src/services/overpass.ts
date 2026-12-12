import type { LineString, Position } from '@urban2053/shared';
import { ROAD_WIDTH_SEARCH_M } from '@urban2053/shared';
import { cacheDirectory, cacheKey, readCache, writeCache } from './cache.js';

export const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
export interface StreetMapData { buildings: Position[][]; highways: { tags: Record<string, string>; coordinates: Position[] }[] }
export type BuildingSource = (street: LineString) => Promise<StreetMapData | null>;

/** Overpass query for building outlines within the search distance of the drawn street line (one request). */
export function buildingQuery(street: LineString): string {
  const points = street.coordinates.map(([lon, lat]) => `${lat.toFixed(6)},${lon.toFixed(6)}`).join(',');
  return `[out:json][timeout:20];(way["building"](around:${ROAD_WIDTH_SEARCH_M + 5},${points});way["highway"](around:8,${points}););out tags geom;`;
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

/**
 * Building footprints and the street's own tags from OpenStreetMap through Overpass: one request per drawn street, one request at a time,
 * at most one per second, cached, with an identifying User-Agent (OSM usage policy). Never pre-fetches.
 */
export function createBuildingSource(contact: string, url = DEFAULT_OVERPASS_URL, fetcher: typeof fetch = fetch, directory = cacheDirectory, timeoutMs = 25_000): BuildingSource {
  let queue: Promise<unknown> = Promise.resolve();
  let lastStarted = 0;
  return async (street) => {
    const key = 'street-map-v1-' + cacheKey(street.coordinates.map(([lon, lat]) => `${lon.toFixed(5)},${lat.toFixed(5)}`).join(';'));
    const cached = (await readCache(directory, key)) as StreetMapData | null;
    if (cached && Array.isArray(cached.buildings) && Array.isArray(cached.highways)) return cached;
    const task = queue.then(async () => {
      const delay = Math.max(0, 1000 - (Date.now() - lastStarted));
      if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
      lastStarted = Date.now();
      try {
        const response = await fetcher(url, {
          method: 'POST',
          headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')', Referer: contact, 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: buildingQuery(street) }).toString(),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) { await response.body?.cancel(); return null; }
        const data = parseStreetMapData(await response.json());
        await writeCache(directory, key, data);
        return data;
      } catch { return null; }
    });
    queue = task.catch(() => null);
    return task;
  };
}
