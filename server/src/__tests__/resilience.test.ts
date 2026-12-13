import type { AddressInfo } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AnalysisSchema, ApiErrorSchema } from '@urban2053/shared';
import { createApp } from '../app.js';
import { createClimateService } from '../services/openMeteo.js';
import { createGeocoder } from '../services/nominatim.js';
import { validatedAnalyzer } from '../services/ai/index.js';
import { saveDemo, loadDemo, listDemos } from '../services/demo.js';
import { warmDemoClimate } from '../services/warmDemoClimate.js';

const offline = vi.fn<typeof fetch>(async () => { throw new Error('Offline'); });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64');
const location = { lat: 41, lon: 28.98, label: 'Test alanı (sentetik)' };
const clock = () => new Date('2026-12-12T00:00:00Z');
const geometry = { site: { type: 'Polygon', coordinates: [[[28.98,41],[28.98035708,41],
  [28.98035708,41.00017966],[28.98,41.00017966],[28.98,41]]] }, sections: [], protected: [], excluded_intervals: [] };
describe('C10 offline backend and snapshots', () => {
  let dir: string, base: string;
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'urban2053-offline-'));
    server = createApp({ env: {}, demoDirectory: dir, geocode: createGeocoder('test@example.invalid', offline, dir),
      dependencies: { climate: createClimateService(offline, dir, clock),
        photo: validatedAnalyzer('gemini', 'test-provider', async () => { throw new Error('Offline'); }) } }).listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    if (dir) await rm(dir, { recursive: true, force: true });
  });
  const send = (path: string, method = 'GET', body?: unknown) => fetch(base + path, { method,
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  async function error(res: Response, status: number, code: string) {
    expect(res.status).toBe(status); expect(ApiErrorSchema.parse(await res.json()).error.code).toBe(code);
  }
  async function create() {
    const res = await send('/api/analyses', 'POST', { location, mode: 'polygon', goal: 'balanced' });
    expect(res.status).toBe(201); return AnalysisSchema.parse(await res.json());
  }
  it('keeps health and local catalogue usable while geocoding is offline', async () => {
    expect(await (await send('/api/health')).json()).toMatchObject({ ok: true });
    expect((await send('/api/catalog/interventions')).status).toBe(200);
    await error(await send('/api/geocode?q=Test'), 503, 'GEOCODE_UNAVAILABLE');
  });
  it('continues with real shared engines after climate and AI failures, then saves and reloads a labelled demo', async () => {
    const a = await create(), path = '/api/analyses/' + a.id;
    await error(await send(path + '/demo/incomplete', 'POST'), 409, 'DEMO_INCOMPLETE');
    const geo = await send(path + '/geometry', 'PUT', { geometry, params: {}, field_measurements: [] });
    expect(geo.status).toBe(200);
    const climate = await send(path + '/climate', 'POST');
    expect(climate.status).toBe(200); expect(await climate.json()).toBeNull();
    const form = new FormData(); form.append('photo', new Blob([Uint8Array.from(png)], { type: 'image/png' }), 'test.png');
    const photo = await fetch(base + path + '/photo', { method: 'POST', body: form });
    expect(photo.status).toBe(200); expect(await photo.json()).toMatchObject({ status: 'failed' });
    const scenarios = await send(path + '/scenarios', 'POST', { goal: 'balanced', params: {} });
    expect(scenarios.status).toBe(200);
    const live = AnalysisSchema.parse(await (await send(path)).json());
    expect(live.is_demo).toBe(false); expect(live.climate).toBeNull();
    expect(live.warnings.length).toBeGreaterThanOrEqual(2);
    expect(live.scenarios.some(s => s.valid)).toBe(true);
    await error(await send(path + '/demo/bad.name', 'POST'), 400, 'INVALID_DEMO_NAME');
    const saved = await send(path + '/demo/offline-test', 'POST');
    expect(saved.status).toBe(201);
    const snapshot = AnalysisSchema.parse(await saved.json());
    expect(snapshot).toEqual({ ...live, is_demo: true });
    expect(await (await send('/api/demo/offline-test')).json()).toEqual(snapshot);
    expect(await loadDemo('offline-test', dir)).toEqual(snapshot);
    expect(await (await send('/api/demo')).json()).toEqual([{ name: 'offline-test', label: live.location.label ?? null, mode: 'polygon', fixture: false, created_at: live.created_at }]);
    expect(AnalysisSchema.parse(await (await send(path)).json()).is_demo).toBe(false);
    await error(await send(path + '/demo/offline-test', 'POST'), 409, 'DEMO_EXISTS');
  });
  it('loads the bundled sample as explicitly non-live data', async () => {
    const example = await loadDemo('ornek-arazi');
    expect(example?.is_demo).toBe(true); expect(example?.warnings[0]).toContain('gerçek saha analizi değildir');
    expect(example?.photo).toMatchObject({ model: 'mock' });
    expect(await listDemos()).toContainEqual(expect.objectContaining({ name: 'ornek-arazi', fixture: true }));
  });
  it('warms only selected saved demo locations and verifies offline cache', async () => {
    const analysis = await create();
    await saveDemo('warm-test', analysis, dir);
    const daily = { time: ['2016-01-01'], temperature_2m_max: [4], temperature_2m_min: [0],
      precipitation_sum: [1], et0_fao_evapotranspiration: [0.4] };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ daily }));
    const result = await warmDemoClimate(['warm-test', 'warm-test', 'missing'], dir, dir, fetcher, clock);
    expect(result.map(x => x.ok)).toEqual([true, false]); expect(fetcher).toHaveBeenCalledOnce();
    expect(await createClimateService(offline, dir, clock)(analysis.location)).not.toBeNull();
  });
  it('returns a failed AI result when its shared deadline expires', async () => {
    const analyzer = validatedAnalyzer('mock', 'mock', async (_img, _prompt, signal) =>
      new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })), 20);
    expect(await analyzer.analyze({ bytes: png, mime: 'image/png' }, [])).toMatchObject({ status: 'failed', error: { code: 'AI_TIMEOUT' } });
  });
  it('aborts climate and geocode network calls and returns null', async () => {
    const hanging = vi.fn<typeof fetch>(async (_url, init) => new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal; signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    }));
    const other = { ...location, lat: 42 };
    expect(await createClimateService(hanging, dir, clock, 20)(other)).toBeNull();
    expect(await createGeocoder('test@example.invalid', hanging, dir, 20)('Baska konum')).toBeNull();
    expect(hanging).toHaveBeenCalledTimes(2);
  });
});
