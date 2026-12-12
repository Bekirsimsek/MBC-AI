import { addScanFeature, classifyOsmTags, emptyScanFeatures, expandBBox, WATER_SEARCH_M, type Position, type ScanBBox, type ScanFeatures } from '@urban2053/shared';
import { cacheDirectory, cacheKey, readCache, writeCache } from './cache.js';

export const DEFAULT_ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
/** Open-Meteo elevation API takes at most 100 coordinates per request. */
export const MAX_ELEVATION_POINTS = 100;

export type ScanMapSource = (bbox: ScanBBox) => Promise<ScanFeatures | null>;
export type ElevationSource = (points: { lat: number; lon: number }[]) => Promise<(number | null)[] | null>;

const box = (b: ScanBBox) => `${b.south.toFixed(6)},${b.west.toFixed(6)},${b.north.toFixed(6)},${b.east.toFixed(6)}`;

/** One Overpass query: water (also a bit outside the region) and land use (inside the region). */
export function scanQuery(bbox: ScanBBox): string {
  const w = box(expandBBox(bbox, WATER_SEARCH_M)), b = box(bbox);
  return `[out:json][timeout:25];(` +
    `way["waterway"~"^(river|stream|canal|ditch|drain|brook|riverbank)$"](${w});` +
    `way["natural"="water"](${w});relation["natural"="water"](${w});way["landuse"~"^(reservoir|basin)$"](${w});` +
    `node["man_made"="water_well"](${w});node["natural"="spring"](${w});` +
    `way["building"](${b});way["landuse"](${b});relation["landuse"](${b});way["natural"="wood"](${b});relation["natural"="wood"](${b});` +
    `);out tags geom;`;
}

type Geom = { lat?: unknown; lon?: unknown }[] | undefined;
type OverpassElement = { type?: string; lat?: unknown; lon?: unknown; tags?: Record<string, unknown>; geometry?: Geom; members?: { role?: string; geometry?: Geom }[] };

const coords = (geometry: Geom): Position[] => Array.isArray(geometry)
  ? geometry.filter((g) => typeof g?.lat === 'number' && typeof g?.lon === 'number').map((g) => [g.lon as number, g.lat as number] as Position)
  : [];
const closed = (ring: Position[]) => ring.length >= 4 && ring[0]![0] === ring.at(-1)![0] && ring[0]![1] === ring.at(-1)![1];

/** Classified scan features from an Overpass `out tags geom` answer; multipolygon relations use their closed outer members. */
export function parseScanFeatures(data: unknown): ScanFeatures {
  const features = emptyScanFeatures();
  const elements = (data as { elements?: unknown })?.elements;
  if (!Array.isArray(elements)) return features;
  for (const el of elements as OverpassElement[]) {
    const tags = Object.fromEntries(Object.entries(el?.tags ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string'));
    if (el?.type === 'node') {
      const kind = classifyOsmTags(tags, 'point');
      if (kind && typeof el.lat === 'number' && typeof el.lon === 'number') addScanFeature(features, kind, [[el.lon, el.lat]]);
    } else if (el?.type === 'way') {
      const ring = coords(el.geometry);
      const kind = classifyOsmTags(tags, closed(ring) ? 'area' : 'line');
      if (kind) addScanFeature(features, kind, ring);
    } else if (el?.type === 'relation' && Array.isArray(el.members)) {
      for (const member of el.members) {
        if (member?.role !== 'outer') continue;
        const ring = coords(member.geometry);
        const kind = classifyOsmTags(tags, closed(ring) ? 'area' : 'line');
        // An open piece of a lake's shore still tells how far the water is.
        if (kind) addScanFeature(features, kind, ring);
        else if (classifyOsmTags(tags, 'area') === 'water_area') addScanFeature(features, 'water_line', ring);
      }
    }
  }
  return features;
}

/**
 * OpenStreetMap features for one scan region through Overpass: one request per scan, one at a time, at most one per
 * second, cached, with an identifying User-Agent (OSM usage policy). Never pre-fetches.
 */
export function createScanMapSource(contact: string, url: string, fetcher: typeof fetch = fetch, directory = cacheDirectory, timeoutMs = 30_000): ScanMapSource {
  let queue: Promise<unknown> = Promise.resolve();
  let lastStarted = 0;
  return async (bbox) => {
    const key = 'land-scan-map-v1-' + cacheKey(box(bbox));
    const cached = (await readCache(directory, key)) as ScanFeatures | null;
    if (cached && Array.isArray(cached.water_lines) && Array.isArray(cached.built_areas)) return cached;
    const task = queue.then(async () => {
      const delay = Math.max(0, 1000 - (Date.now() - lastStarted));
      if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
      lastStarted = Date.now();
      try {
        const response = await fetcher(url, {
          method: 'POST',
          headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')', 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: scanQuery(bbox) }).toString(),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) { await response.body?.cancel(); return null; }
        const features = parseScanFeatures(await response.json());
        await writeCache(directory, key, features);
        return features;
      } catch { return null; }
    });
    queue = task.catch(() => null);
    return task;
  };
}

/** Elevations (Copernicus DEM GLO-90) for up to 100 points in one Open-Meteo request, cached; null on any failure. */
export function createElevationSource(fetcher: typeof fetch = fetch, url = DEFAULT_ELEVATION_URL, directory = cacheDirectory, timeoutMs = 15_000): ElevationSource {
  return async (points) => {
    if (points.length === 0 || points.length > MAX_ELEVATION_POINTS) return null;
    const latitude = points.map((p) => p.lat.toFixed(5)).join(','), longitude = points.map((p) => p.lon.toFixed(5)).join(',');
    const key = 'elevation-v1-' + cacheKey(latitude + '|' + longitude);
    const cached = await readCache(directory, key);
    if (Array.isArray(cached) && cached.length === points.length) return cached as (number | null)[];
    try {
      const response = await fetcher(url + '?' + new URLSearchParams({ latitude, longitude }), { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) { await response.body?.cancel(); return null; }
      const body = await response.json() as { elevation?: unknown };
      if (!Array.isArray(body.elevation) || body.elevation.length !== points.length) return null;
      // The API uses NaN-like or missing values over the sea; anything not finite is unknown, never 0.
      const values = body.elevation.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null));
      await writeCache(directory, key, values);
      return values;
    } catch { return null; }
  };
}
