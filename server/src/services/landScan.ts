import { addScanFeature, classifyOsmTags, emptyScanFeatures, expandBBox, polygonAreaM2, validatePolygon, WATER_SEARCH_M, type Position, type ScanBBox, type ScanFeatures } from '@urban2053/shared';
import { cacheDirectory, cacheKey, readCache, singleFlight, writeCache } from './cache.js';
import { DEFAULT_OVERPASS_URL, EUROPE_OVERPASS_URL, publicOverpassProviders } from './overpass.js';
import type { OverpassPost } from './overpassTransport.js';

export const DEFAULT_ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
/** Open-Meteo elevation API takes at most 100 coordinates per request. */
export const MAX_ELEVATION_POINTS = 100;

export type ScanMapSource = (bbox: ScanBBox) => Promise<ScanFeatures | null>;
export type ElevationSource = (points: { lat: number; lon: number }[]) => Promise<(number | null)[] | null>;

const box = (b: ScanBBox) => `${b.south.toFixed(6)},${b.west.toFixed(6)},${b.north.toFixed(6)},${b.east.toFixed(6)}`;

/** The light variant omits land-use relations. Only full queries can supply a ScanFeatures result. */
export function scanQuery(bbox: ScanBBox, variant: 'full' | 'light' = 'full', seconds = variant === 'full' ? 25 : 15): string {
  const w = box(expandBBox(bbox, WATER_SEARCH_M)), b = box(bbox);
  const relations = variant === 'full' ? `relation["building"](${b});relation["landuse"](${b});relation["natural"="wood"](${b});` : '';
  return `[out:json][timeout:${seconds}];(` +
    `way["waterway"~"^(river|stream|canal|ditch|drain|brook|riverbank)$"](${w});` +
    `way["natural"="water"](${w});relation["natural"="water"](${w});way["landuse"~"^(reservoir|basin)$"](${w});` +
    `node["man_made"="water_well"](${w});node["natural"="spring"](${w});` +
    `way["building"](${b});way["landuse"](${b});way["natural"="wood"](${b});${relations}` +
    `);out tags geom;`;
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function coordinate(value: unknown): Position | null {
  if (!record(value)) return null;
  const { lon, lat } = value;
  return typeof lon === 'number' && Math.abs(lon) <= 180 && typeof lat === 'number' && Math.abs(lat) <= 90 ? [lon, lat] : null;
}

function scanPath(geometry: unknown, area: boolean): Position[] | null {
  if (!Array.isArray(geometry) || geometry.length < (area ? 4 : 2)) return null;
  const points: Position[] = [];
  for (const vertex of geometry) {
    const p = coordinate(vertex);
    const prev = points.at(-1);
    if (!p || (prev && prev[0] === p[0] && prev[1] === p[1])) return null;
    points.push(p);
  }
  if (!area) return points;
  const polygon = { type: 'Polygon' as const, coordinates: [points] };
  const check = validatePolygon(polygon);
  // Shared drawing limits are for user lots. OSM rings can cover larger forests or sub-metre structures.
  if (!check.ok && !check.errors.every(e => e.code === 'POLYGON_TOO_LARGE' ||
    (e.code === 'POLYGON_TOO_SMALL' && polygonAreaM2(polygon) > 0))) return null;
  return points;
}

/** Never trim bad vertices or treat unrepresentable multipolygons as complete coverage. */
export function parseScanFeatures(data: unknown): ScanFeatures | null {
  if (!record(data) || !Array.isArray(data.elements) || data.error != null || data.partial ||
      (data.remark != null && (typeof data.remark !== 'string' || data.remark.trim()))) return null;
  const features = emptyScanFeatures();
  for (const el of data.elements) {
    if (!record(el) || !record(el.tags) || !Object.keys(el.tags).length ||
        Object.values(el.tags).some(v => typeof v !== 'string')) return null;
    const tags = el.tags as Record<string, string>;
    if (el.type === 'node') {
      const p = coordinate(el);
      const kind = classifyOsmTags(tags, 'point');
      if (!p || !kind) return null;
      addScanFeature(features, kind, [p]);
    } else if (el.type === 'way') {
      const line = classifyOsmTags(tags, 'line');
      const kind = line ?? classifyOsmTags(tags, 'area');
      const points = scanPath(el.geometry, !line && (!!kind || !!tags.landuse));
      if (!points) return null;
      if (kind) addScanFeature(features, kind, points);
    } else if (el.type === 'relation') {
      const kind = classifyOsmTags(tags, 'area');
      if (!Array.isArray(el.members) || !el.members.length) return null;
      for (const member of el.members) {
        if (!record(member) || member.role !== 'outer' || (member.type !== undefined && member.type !== 'way')) return null;
        const ring = scanPath(member.geometry, true);
        if (!ring) return null;
        if (kind) addScanFeature(features, kind, ring);
      }
    } else return null;
  }
  return Object.values(features).some(list => list.length) ? features : null;
}

export interface ScanMapOptions {
  /** Explicitly authorized instances only. */
  urls?: string[];
  fetcher?: OverpassPost;
  directory?: string;
  /** Total per scan, including spacing and fallback. */
  timeoutMs?: number;
  log?: (message: string) => void;
}

/** Two full public queries at most. A custom URL never opts into other providers or redirects. */
export function createScanMapSource(contact: string, url: string, options: ScanMapOptions = {}): ScanMapSource {
  const { fetcher = fetch, directory = cacheDirectory, timeoutMs = 40_000, log = (m: string) => console.warn(m) } = options;
  const once = singleFlight<ScanFeatures | null>();
  let queue: Promise<unknown> = Promise.resolve();
  let lastStarted = -Infinity;

  async function load(key: string, bbox: ScanBBox, urls: string[], deadline: number): Promise<ScanFeatures | null> {
    for (const [index, target] of urls.entries()) {
      const delay = Math.max(0, 1000 - (Date.now() - lastStarted));
      if (Date.now() + delay >= deadline) break;
      if (delay) await new Promise<void>(resolve => setTimeout(resolve, delay));
      const start = Date.now();
      const remaining = deadline - start;
      if (remaining <= 0) break;
      // Leave time for the global fallback and a two-second margin for transport.
      const budget = index + 1 < urls.length ? Math.min(16_000, Math.ceil(remaining / (urls.length - index))) : remaining;
      const seconds = Math.max(1, Math.min(25, Math.floor(budget / 1000) - 2));
      const provider = options.urls || url !== DEFAULT_OVERPASS_URL ? 'custom' : new URL(target).hostname;
      let status: number | undefined;
      const report = (category: string) => log(`[land-scan] Overpass ${provider} full ${index + 1}/${urls.length}: ${status ? 'HTTP ' + status : 'no HTTP response'} ${category} (${Date.now() - start} ms)`);
      lastStarted = start;
      const signal = AbortSignal.timeout(budget);
      try {
        const response = await fetcher(target, {
          method: 'POST', redirect: 'error', signal,
          headers: { 'User-Agent': 'URBAN2053/0.1 (' + contact + ')', Referer: contact, Accept: 'application/json',
            'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: scanQuery(bbox, 'full', seconds) }).toString(),
        });
        status = response.status;
        if (status !== 200 || response.headers.has('content-range')) {
          report('invalid HTTP response');
          await response.body?.cancel();
          if ([400, 401, 403].includes(status)) break;
          continue;
        }
        if (/html|xml/i.test(response.headers.get('content-type') ?? '')) {
          report('unexpected HTML/XML');
          await response.body?.cancel();
          continue;
        }
        const body: unknown = await response.json();
        if (record(body) && Array.isArray(body.elements) && !body.elements.length && !body.remark && !body.error) {
          report(target === EUROPE_OVERPASS_URL ? 'empty regional extract (0 elements)' : 'empty (0 elements)');
          continue;
        }
        const features = parseScanFeatures(body);
        if (!features || !record(body) || !Array.isArray(body.elements)) {
          report('invalid or incomplete data');
          continue;
        }
        if (signal.aborted || Date.now() >= deadline) { report('timeout'); continue; }
        report(`OK (${body.elements.length} elements)`);
        await writeCache(directory, key, { elements: body.elements });
        return features;
      } catch (error) {
        report(signal.aborted || (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))
          ? 'timeout' : error instanceof SyntaxError ? 'invalid JSON' : 'request failed');
      }
    }
    log('[land-scan] Harita verisi hiçbir Overpass sunucusundan alınamadı; tarama arazi kullanımı olmadan yapılacak.');
    return null;
  }

  return bbox => {
    const urls = [...new Set(options.urls ?? (url === DEFAULT_OVERPASS_URL
      ? publicOverpassProviders([[bbox.west, bbox.south], [bbox.east, bbox.north]]) : [url]))];
    const key = 'land-scan-map-v2-' + cacheKey(JSON.stringify([urls, 'full', scanQuery(bbox)]));
    return once(key, async () => {
      const deadline = Date.now() + timeoutMs;
      // A disk hit does not wait for an unrelated slow provider.
      const hit = parseScanFeatures(await readCache(directory, key));
      if (hit) return hit;
      const request = queue.then(() => load(key, bbox, urls, deadline));
      queue = request.catch(() => null);
      return request;
    });
  };
}

/** Elevations (Copernicus DEM GLO-90) for up to 100 points in one Open-Meteo request, cached; null on any failure. */
export function createElevationSource(fetcher: typeof fetch = fetch, url = DEFAULT_ELEVATION_URL, directory = cacheDirectory, timeoutMs = 15_000, log: (message: string) => void = (m) => console.warn(m)): ElevationSource {
  return async (points) => {
    if (points.length === 0 || points.length > MAX_ELEVATION_POINTS) return null;
    const latitude = points.map((p) => p.lat.toFixed(5)).join(','), longitude = points.map((p) => p.lon.toFixed(5)).join(',');
    const key = 'elevation-v1-' + cacheKey(latitude + '|' + longitude);
    const cached = await readCache(directory, key);
    if (Array.isArray(cached) && cached.length === points.length) return cached as (number | null)[];
    try {
      const response = await fetcher(url + '?' + new URLSearchParams({ latitude, longitude }), { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) {
        log(`[land-scan] Open-Meteo yükseklik: HTTP ${response.status}`);
        await response.body?.cancel();
        return null;
      }
      const body = await response.json() as { elevation?: unknown };
      if (!Array.isArray(body.elevation) || body.elevation.length !== points.length) { log('[land-scan] Open-Meteo yükseklik: beklenmeyen yanıt'); return null; }
      // The API uses NaN-like or missing values over the sea; anything not finite is unknown, never 0.
      const values = body.elevation.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null));
      await writeCache(directory, key, values);
      return values;
    } catch {
      log('[land-scan] Open-Meteo yükseklik: istek veya yanıt hatası');
      return null;
    }
  };
}
