import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AnalysisSchema, EarthFactsResultSchema, SatelliteResultSchema, SOIL_DEPTHS, SOIL_PROPERTIES, soilUnavailable, type SatelliteRequest,
} from '@urban2053/shared';
import { createApp } from '../app.js';
import { cacheKey, readCache, writeCache } from '../services/cache.js';
import { createNdviSource, createSoilSource, PC_STAC_URL, PC_STATS_URL, SOILGRIDS_URL } from '../services/earthData.js';
import { createSatelliteReader, createSatelliteService } from '../services/satellite.js';

let directory: string;
vi.mock('../services/cache.js', async (original) => ({
  ...await original<typeof import('../services/cache.js')>(), get cacheDirectory() { return directory; },
}));
const http = fetch;
const req: SatelliteRequest = {
  polygon: { type: 'Polygon', coordinates: [[[29, 41], [29.001, 41], [29.001, 41.001], [29, 41.001], [29, 41]]] },
  land_use_tr: null, photo_notes_tr: [],
};
const point = { lat: 41, lon: 29 };
const reader = createSatelliteReader({ AI_PROVIDER: 'mock' });
const image = { bytes: Buffer.from([255, 216, 255, 217]), mime: 'image/jpeg' as const };
const day = 86_400_000;
let time: number;
const now = () => new Date(time);
const options = () => ({ directory, now, log: () => {} });

function soil(masked = false) {
  const values = { clay: 200, sand: 400, silt: 400, phh2o: 70, soc: 100 };
  return { properties: { layers: SOIL_PROPERTIES.map(name => ({
    name, unit_measure: { d_factor: 10 },
    depths: SOIL_DEPTHS.map(label => ({ label, values: { mean: masked ? null : values[name] } })),
  })) } };
}
function providers() {
  const calls = { eox: 0, stac: 0, stats: 0, soil: 0 };
  const fetcher: typeof fetch = async input => {
    const url = String(input);
    if (url.startsWith('https://tiles.maps.eox.at/')) {
      calls.eox++;
      return new Response(image.bytes, { headers: { 'content-type': image.mime } });
    }
    if (url === PC_STAC_URL) {
      calls.stac++;
      return Response.json({ features: [{ id: 'scene-' + calls.stac, properties: { datetime: now().toISOString() } }] });
    }
    if (url.startsWith(PC_STATS_URL)) {
      calls.stats++;
      return Response.json({ properties: { statistics: { ndvi: { mean: 0.42, median: 0.41, valid_pixels: 50 } } } });
    }
    if (url.startsWith(SOILGRIDS_URL)) { calls.soil++; return Response.json(soil()); }
    throw new Error('Unexpected provider');
  };
  return { calls, fetcher };
}
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'earth-cache-'));
  time = Date.parse('2026-01-10T12:00:00Z');
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

async function request(mode: string, path = 'satellite') {
  const server = createApp({ env: { EARTH_DATA: mode, AI_PROVIDER: 'mock' } }).listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/';
    const health = await http(base + 'health');
    expect(await health.json()).toMatchObject({ earth_data: mode !== 'off' });
    const response = path.startsWith('demo') ? await http(base + path) : await http(base + path, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(path.endsWith('/earth') ? { polygon: req.polygon } : req),
    });
    expect(response.status).toBe(200);
    return response.json();
  } finally { server.close(); }
}

describe('Earth cache across app restarts', () => {
  it.each([['on', 'off'], ['off', 'on']])('isolates %s then %s, preserving image, reading and API shape', async (first, second) => {
    const { calls, fetcher } = providers();
    vi.stubGlobal('fetch', fetcher);
    for (const mode of [first, second, first, second]) {
      const previous = { ...calls };
      const result = SatelliteResultSchema.parse(await request(mode));
      expect(result).toMatchObject({ status: 'ok', reading_source: 'mock', image: { width_px: 512 } });
      if (mode === 'off') {
        expect(result.ndvi).toMatchObject({ status: 'unavailable', median: null });
        expect(result.soil).toMatchObject({ status: 'unavailable', ph: null });
        expect(calls).toMatchObject({ stac: previous.stac, stats: previous.stats, soil: previous.soil });
      } else {
        expect(result.ndvi?.status).toBe('ok');
        expect(result.soil?.status).toBe('ok');
      }
    }
    expect(calls).toEqual({ eox: 2, stac: 1, stats: 1, soil: 1 });
  });

  it('ignores old satellite and soil entries without removing user cache files', async () => {
    const { calls, fetcher } = providers();
    vi.stubGlobal('fetch', fetcher);
    const old = cacheKey(JSON.stringify(['satellite-v3', reader.name, reader.model, false, req]));
    await writeCache(directory, old, { status: 'failed' });
    await writeCache(directory, 'soil-v1-' + cacheKey('41.000,29.000'), { ...soilUnavailable(), status: 'no_data' });
    expect(SatelliteResultSchema.parse(await request('on')).soil?.status).toBe('ok');
    expect(calls.soil).toBe(1);
    expect(await readCache(directory, old)).toEqual({ status: 'failed' });
  });

  it('shares the measurements-only endpoint cache and suppresses its providers in off mode', async () => {
    const { calls, fetcher } = providers();
    vi.stubGlobal('fetch', fetcher);
    const facts = EarthFactsResultSchema.parse(await request('on', 'satellite/earth'));
    expect(facts.ndvi?.status).toBe('ok');
    expect(facts.soil?.status).toBe('ok');
    expect(calls.eox).toBe(0);
    expect(await request('on')).toMatchObject(facts);
    expect(await request('off', 'satellite/earth')).toMatchObject({
      ndvi: { status: 'unavailable', median: null }, soil: { status: 'unavailable', ph: null },
    });
    expect(calls).toEqual({ eox: 1, stac: 1, stats: 1, soil: 1 });
  });

  it('loads the labelled demo offline in either mode', async () => {
    const blocked = vi.fn(async () => { throw new Error('offline'); });
    vi.stubGlobal('fetch', blocked);
    for (const mode of ['off', 'on']) expect(AnalysisSchema.parse(await request(mode, 'demo/ornek-arazi')).is_demo).toBe(true);
    expect(blocked).not.toHaveBeenCalled();
  });
});

describe('Earth cache lifetimes', () => {
  it('bypasses even supplied providers in off mode across months', async () => {
    const ndvi = vi.fn(), soil = vi.fn(), fetchImage = vi.fn(async () => image);
    const service = createSatelliteService(fetchImage, reader, directory, { mode: 'off', now, ndvi, soil });
    const first = await service.check(req);
    expect(await service.earth!({ polygon: req.polygon })).toMatchObject({ ndvi: { median: null }, soil: { ph: null } });
    time += 31 * day;
    expect(await service.check(req)).toEqual(first);
    expect(fetchImage).toHaveBeenCalledTimes(1);
    expect(ndvi).not.toHaveBeenCalled();
    expect(soil).not.toHaveBeenCalled();
  });

  it('shares concurrent satellite work and the underlying measurements for the same area', async () => {
    const { calls, fetcher } = providers();
    const opts = { ...options(), fetcher };
    const earth = { now, ndvi: createNdviSource(opts), soil: createSoilSource(opts) };
    const fetchImage = vi.fn(async () => image);
    const service = createSatelliteService(fetchImage, reader, directory, earth);
    const [one, two, ndvi, soil] = await Promise.all([service.check(req), service.check(req), earth.ndvi(req.polygon), earth.soil(point)]);
    expect(one).toEqual(two);
    expect(one).toMatchObject({ ndvi, soil });
    expect(fetchImage).toHaveBeenCalledTimes(1);
    expect(calls).toMatchObject({ stac: 1, stats: 1, soil: 1 });
  });

  it('rechecks NDVI in the next UTC month and reuses valid soil', async () => {
    const { calls, fetcher } = providers();
    const opts = { ...options(), fetcher };
    const earth = { now, ndvi: createNdviSource(opts), soil: createSoilSource(opts) };
    const fetchImage = vi.fn(async () => image);
    const service = createSatelliteService(fetchImage, reader, directory, earth);
    time = Date.parse('2026-01-31T23:59:59.999Z');
    expect((await service.check(req))?.ndvi?.scene_id).toBe('scene-1');
    await service.check(req);
    expect(calls.stac).toBe(1);
    time++;
    expect((await service.check(req))?.ndvi?.scene_id).toBe('scene-2');
    expect(calls).toMatchObject({ stac: 2, stats: 2, soil: 1 });
    expect(fetchImage).toHaveBeenCalledTimes(1);
  });

  it('expires a masked point 24h from the original soil response, even under a newer satellite result', async () => {
    const { fetcher } = providers();
    const query = vi.fn().mockResolvedValueOnce(Response.json(soil(true))).mockResolvedValueOnce(Response.json(soil()));
    const source = () => createSoilSource({ ...options(), fetcher: query });
    expect((await source()(point)).status).toBe('no_data');
    const check = () => createSatelliteService(async () => image, reader, directory, {
      mode: 'on', now, ndvi: createNdviSource({ ...options(), fetcher }), soil: source(),
    }).check(req);
    time += day - 1;
    expect((await check())?.soil?.status).toBe('no_data');
    expect((await check())?.soil?.status).toBe('no_data');
    expect(query).toHaveBeenCalledTimes(1);
    time++;
    expect((await check())?.soil?.status).toBe('ok');
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('never hides an expired negative behind a failed refresh or caches that failure', async () => {
    const { fetcher } = providers();
    const query = vi.fn().mockResolvedValueOnce(Response.json(soil(true)))
      .mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(Response.json(soil()));
    const check = () => createSatelliteService(async () => image, reader, directory, {
      now, ndvi: createNdviSource({ ...options(), fetcher }), soil: createSoilSource({ ...options(), fetcher: query }),
    }).check(req);
    expect((await check())?.soil?.status).toBe('no_data');
    time += day;
    expect((await check())?.soil).toMatchObject({ status: 'unavailable', ph: null });
    expect((await check())?.soil?.status).toBe('ok');
    expect(query).toHaveBeenCalledTimes(3);
  });

  it('coalesces concurrent requests for a rounded point and releases it after failure', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json(soil()));
    const source = createSoilSource({ ...options(), fetcher });
    const pair = () => Promise.all([source(point), source({ lat: 41.0001, lon: 29.0001 })]);
    expect((await pair()).map(s => s.status)).toEqual(['unavailable', 'unavailable']);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect((await pair()).map(s => s.status)).toEqual(['ok', 'ok']);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('retries after HTTP errors, broken JSON and incomplete or invalid layers', async () => {
    const partial = soil();
    partial.properties.layers[0]!.depths.pop();
    const invalid = soil();
    invalid.properties.layers[0]!.depths[0]!.values.mean = -1;
    const incomplete = soil(true);
    incomplete.properties.layers[1]!.depths[0]!.values.mean = 1;
    const excessive = soil();
    excessive.properties.layers[1]!.depths[0]!.values.mean = 1500;
    const fetcher = vi.fn();
    for (const response of [new Response('', { status: 503 }), new Response('{'), Response.json({ properties: { layers: [] } }),
      Response.json(partial), Response.json(invalid), Response.json(incomplete), Response.json(excessive), Response.json(soil())]) fetcher.mockResolvedValueOnce(response);
    const query = () => createSoilSource({ ...options(), fetcher })(point);
    for (let i = 0; i < 7; i++) expect((await query()).status).toBe('unavailable');
    expect((await query()).status).toBe('ok');
    expect(fetcher).toHaveBeenCalledTimes(8);
  });
});
