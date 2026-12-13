import {
  NDVI_LOOKBACK_DAYS, NDVI_MAX_CLOUD_PCT, SOIL_DEPTHS, SOIL_PROPERTIES, SoilSummarySchema, ndviUnavailable, soilUnavailable, summarizeNdvi, summarizeSoil,
  type NdviSummary, type Polygon, type SoilSummary,
} from '@urban2053/shared';
import { cacheDirectory, cacheKey, readCache, singleFlight, writeCache } from './cache.js';

/**
 * Measured vegetation (NDVI) and modelled topsoil for one drawn area. Both are optional extras: any failure returns an
 * "unavailable" summary and the analysis goes on without them. One request per user action, cached, never pre-fetched.
 */
export type NdviSource = (polygon: Polygon) => Promise<NdviSummary>;
export type SoilSource = (point: { lat: number; lon: number }) => Promise<SoilSummary>;

export const PC_STAC_URL = 'https://planetarycomputer.microsoft.com/api/stac/v1/search';
export const PC_STATS_URL = 'https://planetarycomputer.microsoft.com/api/data/v1/item/statistics';
export const SOILGRIDS_URL = 'https://rest.isric.org/soilgrids/v2.0/properties/query';
const NDVI_EXPRESSION = '(B08-B04)/(B08+B04)';

type Log = (message: string) => void;
const defaultLog: Log = (m) => console.warn(m);

export interface EarthOptions { fetcher?: typeof fetch; directory?: string; timeoutMs?: number; now?: () => Date; log?: Log; userAgent?: string }

const round = (v: number, step: number) => Math.round(v / step) * step;

export const ndviMonth = (date: Date) => date.toISOString().slice(0, 7);

/** Least cloudy Sentinel-2 L2A scene of the last year over the area, then NDVI statistics inside the area. */
export function createNdviSource(options: EarthOptions = {}): NdviSource {
  const { fetcher = fetch, directory = cacheDirectory, timeoutMs = 15_000, now = () => new Date(), log = defaultLog } = options;
  const once = singleFlight<NdviSummary>();
  async function load(key: string, polygon: Polygon, end: Date) {
    const start = new Date(end.getTime() - NDVI_LOOKBACK_DAYS * 86_400_000);
    const cached = await readCache(directory, key) as NdviSummary | null;
    if (cached?.status === 'ok') return cached;
    try {
      const search = await fetcher(PC_STAC_URL, {
        method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/geo+json' }, signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          collections: ['sentinel-2-l2a'], intersects: polygon, limit: 1,
          datetime: `${start.toISOString().slice(0, 19)}Z/${end.toISOString().slice(0, 19)}Z`,
          query: { 'eo:cloud_cover': { lt: NDVI_MAX_CLOUD_PCT } },
          sortby: [{ field: 'properties.eo:cloud_cover', direction: 'asc' }],
          fields: { include: ['id', 'properties.datetime', 'properties.eo:cloud_cover'], exclude: ['assets', 'links', 'geometry', 'bbox'] },
        }),
      });
      if (!search.ok) { log(`[ndvi] STAC HTTP ${search.status}`); await search.body?.cancel(); return ndviUnavailable(); }
      const found = await search.json() as { features?: { id?: unknown; properties?: { datetime?: unknown; 'eo:cloud_cover'?: unknown } }[] };
      const item = found.features?.[0];
      if (!item || typeof item.id !== 'string') return ndviUnavailable('Son bir yılda bu alan için az bulutlu Sentinel-2 sahnesi bulunamadı; ölçülmüş bitki örtüsü yok.');
      const query = new URLSearchParams({ collection: 'sentinel-2-l2a', item: item.id, expression: NDVI_EXPRESSION, asset_as_band: 'true' });
      const stats = await fetcher(`${PC_STATS_URL}?${query}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({ type: 'Feature', properties: {}, geometry: polygon }),
      });
      if (!stats.ok) { log(`[ndvi] statistics HTTP ${stats.status}`); await stats.body?.cancel(); return ndviUnavailable(); }
      const body = await stats.json() as { properties?: { statistics?: Record<string, unknown> } };
      const values = Object.values(body.properties?.statistics ?? {})[0];
      const summary = summarizeNdvi(values, {
        id: item.id,
        datetime: typeof item.properties?.datetime === 'string' ? item.properties.datetime : null,
        cloud_pct: typeof item.properties?.['eo:cloud_cover'] === 'number' ? item.properties['eo:cloud_cover'] : null,
      });
      if (summary.status === 'ok') await writeCache(directory, key, summary);
      return summary;
    } catch (error) {
      log(`[ndvi] ${error instanceof Error ? error.name : 'error'}`);
      return ndviUnavailable();
    }
  }
  return polygon => {
    const end = now();
    const rings = polygon.coordinates.map(r => r.map(([x, y]) => [round(x!, 1e-5), round(y!, 1e-5)]));
    const key = 'ndvi-v1-' + cacheKey(JSON.stringify([rings, ndviMonth(end)]));
    return once(key, () => load(key, polygon, end));
  };
}

// Masked areas usually persist. Recheck after one day to bound stale negatives without polling.
const NO_DATA_TTL_MS = 24 * 60 * 60 * 1000;

type Layer = { name?: unknown; unit_measure?: { d_factor?: unknown }; depths?: { label?: unknown; values?: { mean?: unknown } }[] };

/** Only a complete set of explicit nulls establishes a masked point. Partial replies are retryable. */
function soilResponse(body: unknown): SoilSummary {
  const layers = (body as { properties?: { layers?: Layer[] } })?.properties?.layers;
  if (!Array.isArray(layers) || layers.length !== SOIL_PROPERTIES.length) return soilUnavailable();
  let missing = 0;
  for (const name of SOIL_PROPERTIES) {
    const layer = layers.find(l => l?.name === name);
    const factor = layer?.unit_measure?.d_factor;
    if (typeof factor !== 'number' || !Number.isFinite(factor) || factor <= 0 ||
        !Array.isArray(layer?.depths) || layer.depths.length !== SOIL_DEPTHS.length) return soilUnavailable();
    for (const label of SOIL_DEPTHS) {
      const value = layer.depths.find(d => d?.label === label)?.values?.mean;
      if (value === null) { missing++; continue; }
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return soilUnavailable();
      // Reject impossible percentages, pH or carbon mass fractions before normalization.
      if (name === 'phh2o') {
        if (value === 0 || value >= 14 * factor) return soilUnavailable();
      } else if (value > (name === 'soc' ? 1000 : 100) * factor) return soilUnavailable();
    }
  }
  if (missing && missing !== SOIL_PROPERTIES.length * SOIL_DEPTHS.length) return soilUnavailable();
  const summary = summarizeSoil(body);
  if (!missing && (summary.status !== 'ok' || summary.ph === null)) return soilUnavailable();
  return summary;
}

/** One SoilGrids point query (0–30 cm). SoilGrids asks for fair use, so calls are spaced and cached per ~200 m. */
export function createSoilSource(options: EarthOptions = {}): SoilSource {
  const { fetcher = fetch, directory = cacheDirectory, timeoutMs = 15_000, log = defaultLog, now = () => new Date(), userAgent = 'URBAN2053/0.1' } = options;
  let queue: Promise<unknown> = Promise.resolve();
  let last = 0;
  const once = singleFlight<SoilSummary>();
  async function load(key: string, la: string, lo: string) {
    const entry = await readCache(directory, key) as { summary?: unknown; cachedAt?: number } | null;
    const cached = entry && SoilSummarySchema.safeParse(entry.summary);
    if (cached?.success) {
      const age = now().getTime() - (entry?.cachedAt ?? NaN);
      if (cached.data.status === 'ok' || (cached.data.status === 'no_data' && age >= 0 && age < NO_DATA_TTL_MS)) return cached.data;
    }
    const task = queue.then(async () => {
      const wait = Math.max(0, 1000 - (Date.now() - last));
      if (wait) await new Promise<void>((resolve) => setTimeout(resolve, wait));
      last = Date.now();
      const params = new URLSearchParams({ lon: lo, lat: la, value: 'mean' });
      for (const p of SOIL_PROPERTIES) params.append('property', p);
      for (const d of SOIL_DEPTHS) params.append('depth', d);
      try {
        const response = await fetcher(`${SOILGRIDS_URL}?${params}`, { headers: { accept: 'application/json', 'User-Agent': userAgent }, signal: AbortSignal.timeout(timeoutMs) });
        if (!response.ok) { log(`[soil] SoilGrids HTTP ${response.status}`); await response.body?.cancel(); return soilUnavailable(); }
        const summary = soilResponse(await response.json());
        if (summary.status !== 'unavailable') await writeCache(directory, key, { cachedAt: now().getTime(), summary });
        return summary;
      } catch (error) {
        log(`[soil] ${error instanceof Error ? error.name : 'error'}`);
        return soilUnavailable();
      }
    });
    queue = task.catch(() => null);
    return task;
  }
  return ({ lat, lon }) => {
    const [la, lo] = [round(lat, 0.002).toFixed(3), round(lon, 0.002).toFixed(3)];
    const key = 'soil-v2-' + cacheKey(la + ',' + lo);
    return once(key, () => load(key, la, lo));
  };
}

export const offNdviSource: NdviSource = async () => ndviUnavailable('Ölçülmüş bitki örtüsü (NDVI) sunucuda kapalı (EARTH_DATA=off).');
export const offSoilSource: SoilSource = async () => ({ ...soilUnavailable(), note_tr: 'Toprak verisi sunucuda kapalı (EARTH_DATA=off); toprak sahada incelenmeli.' });

/** Polygon centroid by vertex mean of the outer ring (good enough for a 250 m soil grid). */
export function polygonCenter(polygon: Polygon): { lat: number; lon: number } {
  const ring = polygon.coordinates[0]!;
  const pts = ring.length > 1 && ring[0]![0] === ring.at(-1)![0] && ring[0]![1] === ring.at(-1)![1] ? ring.slice(0, -1) : ring;
  return { lon: pts.reduce((s, p) => s + p[0]!, 0) / pts.length, lat: pts.reduce((s, p) => s + p[1]!, 0) / pts.length };
}
