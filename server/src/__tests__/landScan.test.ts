import type { AddressInfo } from 'node:net';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CLIMATE_SOURCE, emptyScanFeatures, LandScanSchema, NdviSummarySchema, SoilSummarySchema, ndviUnavailable, soilUnavailable, type ClimateSummary, type Position, type ScanFeatures } from '@urban2053/shared';
import { createApp } from '../app.js';
import { createElevationSource, createScanMapSource, parseScanFeatures, scanQuery } from '../services/landScan.js';

const LAT = 39.9, LON = 32.8;
const M_LAT = 1 / 111_195, M_LON = 1 / (111_195 * Math.cos((LAT * Math.PI) / 180));
const P = (x: number, y: number): Position => [LON + x * M_LON, LAT + y * M_LAT];
const rect = (x: number, y: number, w: number, h: number): Position[] => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)];
const geom = (ring: Position[]) => ring.map(([lon, lat]) => ({ lat, lon }));
const bbox = { south: LAT, west: LON, north: LAT + 1000 * M_LAT, east: LON + 1000 * M_LON };
const climate: ClimateSummary = {
  source: CLIMATE_SOURCE, period: { start: '2016-01-01', end: '2025-12-31' }, annual_precip_mm: 400, summer_precip_mm: 40,
  hottest_month_mean_max_c: 30, coldest_month_mean_min_c: -3, abs_min_c: -14, hot_days_over_30_per_year: 40, aridity_index: 0.4,
  grid_note: '~25 km ızgara, kentsel mikroklima yansımaz',
};

const overpassAnswer = { elements: [
  { type: 'way', id: 1, tags: { waterway: 'stream' }, geometry: geom([P(0, -100), P(0, 1100)]) },
  { type: 'way', id: 2, tags: { building: 'yes' }, geometry: geom(rect(700, 700, 300, 300)) },
  { type: 'way', id: 3, tags: { landuse: 'farmland' }, geometry: geom(rect(0, 0, 300, 1000)) },
  { type: 'relation', id: 4, tags: { type: 'multipolygon', landuse: 'forest' }, members: [{ role: 'outer', geometry: geom(rect(700, 0, 300, 300)) }] },
  { type: 'way', id: 5, tags: { waterway: 'canal' }, geometry: geom([P(-500, 0), P(-500, 200)]) },
  { type: 'node', id: 6, lat: LAT + 10 * M_LAT, lon: LON + 10 * M_LON, tags: { man_made: 'water_well' } },
  { type: 'way', id: 7, tags: { highway: 'primary' }, geometry: geom([P(0, 0), P(100, 0)]) },
] };

describe('Overpass land scan data', () => {
  it('asks for water around the region and land use inside it, in one query', () => {
    const q = scanQuery(bbox);
    expect(q.startsWith('[out:json]')).toBe(true);
    expect(q).toContain('node["man_made"="water_well"]');
    expect(q).toContain('way["building"]');
    expect(q).toContain('relation["landuse"]');
    expect(q).toContain('out body geom;');
    // The water box is 1.5 km larger than the region.
    expect(q).toContain(`(${(bbox.south - 1500 * M_LAT).toFixed(6)},`);
  });

  it('classifies ways, nodes and multipolygon outer members', () => {
    const f = parseScanFeatures(overpassAnswer);
    if (!f) throw new Error('Expected valid full coverage');
    expect(f.water_lines).toHaveLength(2); // the stream and canal
    expect(f.built_areas).toHaveLength(1);
    expect(f.farm_areas).toHaveLength(1);
    expect(f.forest_areas).toHaveLength(1);
    expect(f.water_points).toHaveLength(1);
    expect(parseScanFeatures({ nope: 1 })).toBeNull();
    // A valid hole is preserved, an unclosed shore is incomplete.
    const outer = { role: 'outer', geometry: geom(rect(700, 0, 300, 300)) };
    const inner = { role: 'inner', geometry: geom(rect(750, 50, 10, 10)) };
    const shore = { role: 'outer', geometry: geom([P(-500, 0), P(-500, 200)]) };
    expect(parseScanFeatures({ elements: [{ type: 'relation', tags: { landuse: 'forest' }, members: [outer, inner] }] })).not.toBeNull();
    expect(parseScanFeatures({ elements: [{ type: 'relation', tags: { natural: 'water' }, members: [shore] }] })).toBeNull();
  });

  it('sends one identified POST with a Referer, caches it, and returns null on failure', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'scan-'));
    const fetcher = vi.fn(async () => new Response(JSON.stringify(overpassAnswer)));
    const source = createScanMapSource('https://example.test/contact', 'https://overpass.test/api', { fetcher: fetcher as unknown as typeof fetch, directory: dir, log: () => {} });
    expect((await source(bbox))!.built_areas).toHaveLength(1);
    expect((await source(bbox))!.farm_areas).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://overpass.test/api');
    const headers = init.headers as Record<string, string>;
    expect(headers['User-Agent']).toBe('URBAN2053/0.1 (https://example.test/contact)');
    expect(headers.Referer).toBe('https://example.test/contact');
  });

  it('uses full queries on explicitly authorized mirrors and logs safe failure categories', async () => {
    const log = vi.fn();
    const calls: { url: string; query: string }[] = [];
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, query: new URLSearchParams(String(init.body)).get('data') ?? '' });
      if (calls.length === 1) return new Response('<html><body>406 Not Acceptable</body></html>', { status: 406 });
      if (calls.length === 2) return new Response(JSON.stringify({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1' }));
      return new Response(JSON.stringify(overpassAnswer));
    });
    const source = createScanMapSource('c', 'https://a.test', { urls: ['https://a.test', 'https://b.test', 'https://c.test'], fetcher: fetcher as unknown as typeof fetch, directory: await mkdtemp(join(tmpdir(), 'scan-')), log });
    const features = await source(bbox);
    expect(features!.built_areas).toHaveLength(1);
    expect(calls.map((c) => c.url)).toEqual(['https://a.test', 'https://b.test', 'https://c.test']);
    expect(calls[0]!.query).toContain('relation["landuse"]');
    expect(calls[2]!.query).toContain('relation["landuse"]');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('HTTP 406 invalid HTTP response'));
    expect(log).toHaveBeenCalledWith(expect.stringContaining('HTTP 200 invalid or incomplete data'));
    expect(log.mock.calls.flat().join(' ')).not.toMatch(/Not Acceptable|Query timed out/);
  }, 10_000);

  it('returns null after every try fails, and says so in the log', async () => {
    const log = vi.fn();
    const fetcher = vi.fn(async () => { throw new TypeError('fetch failed'); });
    const source = createScanMapSource('c', 'https://a.test', { urls: ['https://a.test', 'https://b.test'], fetcher: fetcher as unknown as typeof fetch, directory: await mkdtemp(join(tmpdir(), 'scan-')), log });
    expect(await source(bbox)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('no HTTP response request failed'));
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining('hiçbir Overpass sunucusundan alınamadı'));
  }, 10_000);
});

describe('Open-Meteo elevation', () => {
  it('asks once for all points, keeps unknown values null, and caches', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'elev-'));
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ elevation: [890, null] })));
    const source = createElevationSource(fetcher as unknown as typeof fetch, 'https://elev.test/v1/elevation', dir);
    const points = [{ lat: 39.9, lon: 32.8 }, { lat: 39.91, lon: 32.81 }];
    expect(await source(points)).toEqual([890, null]);
    expect(await source(points)).toEqual([890, null]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url] = fetcher.mock.calls[0] as unknown as [string];
    expect(url).toContain('latitude=39.90000%2C39.91000');
  });

  it('refuses more than 100 points and returns null on a bad answer', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'elev-'));
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ elevation: [1] })));
    const source = createElevationSource(fetcher as unknown as typeof fetch, 'https://elev.test', dir, 15_000, () => {});
    expect(await source(Array.from({ length: 101 }, () => ({ lat: 1, lon: 1 })))).toBeNull();
    expect(await source([{ lat: 1, lon: 1 }, { lat: 2, lon: 2 }])).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('POST /api/land-scan', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let url: string;
  let features: ScanFeatures | null = parseScanFeatures(overpassAnswer);
  let elevations: (number | null)[] | null = Array.from({ length: 100 }, () => 900);
  let climateValue: ClimateSummary | null = climate;
  beforeAll(async () => {
    server = createApp({ env: {}, landScan: { map: async () => features, elevation: async () => elevations, climate: async () => climateValue, ndvi: async () => ndviUnavailable(), soil: async () => { throw new Error('down'); } } }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/land-scan';
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const post = (body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('returns a classified grid that passes the schema', async () => {
    const response = await post({ bbox });
    expect(response.status).toBe(200);
    const body = await response.json() as { scan: unknown; warnings: string[] };
    const scan = LandScanSchema.parse(body.scan);
    expect(scan.cells).toHaveLength(100);
    expect(scan.counts.agriculture).toBeGreaterThan(0);
    expect(scan.counts.trees).toBeGreaterThan(0);
    expect(scan.counts.unsuitable).toBeGreaterThan(0);
    expect(body.warnings).toEqual([]);
  });

  it('adds measured NDVI and soil beside the scan, and keeps working when they fail', async () => {
    const body = await (await post({ bbox })).json() as { scan: unknown; ndvi: unknown; soil: unknown };
    expect(NdviSummarySchema.parse(body.ndvi).status).toBe('unavailable');
    expect(body.soil).toBeNull();
    LandScanSchema.parse(body.scan);
    expect(SoilSummarySchema.parse(soilUnavailable()).status).toBe('unavailable');
  });

  it('still answers without elevation and climate, with warnings', async () => {
    elevations = null; climateValue = null;
    const body = await (await post({ bbox })).json() as { scan: { data_status: unknown }; warnings: string[] };
    expect(body.scan.data_status).toEqual({ map: true, elevation: false, climate: false });
    expect(body.warnings).toHaveLength(2);
    elevations = Array.from({ length: 100 }, () => 900); climateValue = climate;
  });

  it('reports an answered empty query without implying vacant land or a network failure', async () => {
    features = emptyScanFeatures();
    try {
      const response = await post({ bbox });
      expect(response.status).toBe(200);
      const body = await response.json() as { scan: unknown; warnings: string[] };
      const scan = LandScanSchema.parse(body.scan);
      expect(scan.data_status.map).toBe(true);
      expect(body.warnings[0]).toContain('boş olduğunu göstermez');
      expect(body.warnings.join(' ')).not.toContain('Harita verisi alınamadı');
      expect(scan.cells.every(cell => cell.existing === null && cell.water_distance_m === null &&
        cell.reasons_tr.some(reason => reason.includes('OpenStreetMap')))).toBe(true);
    } finally { features = parseScanFeatures(overpassAnswer); }
  });

  it('scans on slope and climate alone when the map data is unavailable, and says so', async () => {
    features = null;
    const response = await post({ bbox });
    expect(response.status).toBe(200);
    const body = await response.json() as { scan: { data_status: { map: boolean }; notes_tr: string[] }; warnings: string[] };
    expect(body.scan.data_status.map).toBe(false);
    expect(body.scan.notes_tr[0]).toContain('Harita verisi (OpenStreetMap) alınamadı');
    expect(body.warnings[0]).toContain('Harita verisi alınamadı');
    features = parseScanFeatures(overpassAnswer);
  });

  it('answers 503 in Turkish when neither map nor elevation data is available', async () => {
    features = null; elevations = null;
    const response = await post({ bbox });
    expect(response.status).toBe(503);
    expect((await response.json() as { error: { code: string } }).error.code).toBe('MAP_DATA_UNAVAILABLE');
    features = parseScanFeatures(overpassAnswer); elevations = Array.from({ length: 100 }, () => 900);
  });

  it('rejects invalid and oversized regions', async () => {
    expect((await post({ bbox: { ...bbox, north: bbox.south - 0.1 } })).status).toBe(400);
    expect((await post({ area: 1 })).status).toBe(400);
    const big = await post({ bbox: { ...bbox, north: LAT + 0.05, east: LON + 0.05 } });
    expect(big.status).toBe(400);
    expect((await big.json() as { error: { code: string; message_tr: string } }).error).toMatchObject({ code: 'SCAN_AREA', message_tr: expect.stringContaining('km²') });
  });
});
