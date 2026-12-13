import type { AddressInfo } from 'node:net';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalysisSchema, ApiErrorSchema, ClimateSummarySchema, CONTRACT_VERSION, CLIMATE_SOURCE } from '@urban2053/shared';
import { createApp } from '../app.js';
import { createAnalysisStore } from '../store.js';
import { saveDemo } from '../services/demo.js';

const location = { lat: 41.2, lon: 32.6, label: 'Test alanı' };
const climate = ClimateSummarySchema.parse({
  source: CLIMATE_SOURCE, period: { start: '2016-01-01', end: '2025-12-31' },
  annual_precip_mm: null, summer_precip_mm: null, hottest_month_mean_max_c: null,
  coldest_month_mean_min_c: null, abs_min_c: null, hot_days_over_30_per_year: null,
  aridity_index: null, grid_note: 'Test fixture',
});

describe('C5 HTTP acceptance coverage', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let directory: string;
  let baseUrl: string;
  let demo: ReturnType<typeof AnalysisSchema.parse>;
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'urban2053-http-'));
    const sample = createAnalysisStore().create({ location, mode: 'corridor', goal: 'balanced' });
    demo = await saveDemo('test-demo', sample, directory);
    await writeFile(join(directory, 'unlabelled.json'), JSON.stringify(sample), 'utf8');
    server = createApp({
      env: { AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-secret',
        SATELLITE_TILE_URL: 'https://example.invalid/{z}/{x}/{y}', SATELLITE_ATTRIBUTION: 'Test',
        SATELLITE_API_KEY: 'satellite-test-secret' },
      demoDirectory: directory,
      dependencies: {
        climate: async () => climate,
        catalog: async () => ({ ok: false, errors: [{ code: 'CATALOG_UNAVAILABLE', message_tr: 'Test kataloğu yok.' }] }),
        measure: () => ({ ok: false, errors: [{ code: 'NOT_IMPLEMENTED', message_tr: 'Test motoru hazır değil.' }] }),
      },
    }).listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    baseUrl = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (directory) await rm(directory, { recursive: true, force: true });
  });
  const request = (path: string, method = 'GET', body?: unknown) =>
    fetch(baseUrl + path, { method, ...(body === undefined ? {} : {
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }) });
  async function checkError(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(code);
  }
  async function create() {
    const response = await request('/api/analyses', 'POST', { location, mode: 'corridor', goal: 'balanced' });
    expect(response.status).toBe(201);
    return AnalysisSchema.parse(await response.json());
  }
  it('reports configured providers without exposing API keys or tile URLs', async () => {
    const response = await request('/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true, contract_version: CONTRACT_VERSION, ai_configured: true, ai_mode: 'live', satellite_configured: true, earth_data: true,
    });
  });
  it('returns the labelled demo snapshot via HTTP', async () => {
    const response = await request('/api/demo/test-demo');
    expect(response.status).toBe(200);
    expect(AnalysisSchema.parse(await response.json())).toEqual(demo);
  });
  it('rejects missing, unlabelled and unsafe demo names', async () => {
    await checkError(await request('/api/demo/missing'), 404, 'DEMO_NOT_FOUND');
    await checkError(await request('/api/demo/unlabelled'), 404, 'DEMO_NOT_FOUND');
    await checkError(await request('/api/demo/bad%2Fname'), 400, 'INVALID_DEMO_NAME');
  });
  it('returns a common error for both unavailable catalogs', async () => {
    for (const kind of ['plants', 'interventions']) {
      await checkError(await request('/api/catalog/' + kind), 503, 'CATALOG_UNAVAILABLE');
    }
  });
  it('persists a successful climate response in the analysis', async () => {
    const a = await create();
    const response = await request('/api/analyses/' + a.id + '/climate', 'POST');
    expect(response.status).toBe(200);
    expect(ClimateSummarySchema.parse(await response.json())).toEqual(climate);
    const saved = AnalysisSchema.parse(await (await request('/api/analyses/' + a.id)).json());
    expect(saved.climate).toEqual(climate);
    expect(saved.warnings).toEqual([]);
  });
  it('returns 503 without saving invented geometry measurements when the engine is pending', async () => {
    const a = await create();
    const geometry = {
      site: { type: 'LineString', coordinates: [[32.6, 41.2], [32.6002, 41.2]] },
      sections: [
        { type: 'LineString', coordinates: [[32.6, 41.2], [32.6, 41.20002]] },
        { type: 'LineString', coordinates: [[32.6002, 41.2], [32.6002, 41.20002]] },
      ], protected: [], excluded_intervals: [],
    };
    await checkError(await request('/api/analyses/' + a.id + '/geometry', 'PUT',
      { geometry, params: {}, field_measurements: [] }), 503, 'NOT_IMPLEMENTED');
    const saved = AnalysisSchema.parse(await (await request('/api/analyses/' + a.id)).json());
    expect(saved.geometry).toBeNull();
    expect(saved.measurements).toEqual([]);
  });
  it('returns 404 for missing analysis on mutation endpoints', async () => {
    await checkError(await request('/api/analyses/missing/geometry', 'PUT', {}), 404, 'ANALYSIS_NOT_FOUND');
    await checkError(await request('/api/analyses/missing/observations', 'PATCH', {}), 404, 'ANALYSIS_NOT_FOUND');
    await checkError(await request('/api/analyses/missing/scenarios', 'POST', {}), 404, 'ANALYSIS_NOT_FOUND');
  });
});
