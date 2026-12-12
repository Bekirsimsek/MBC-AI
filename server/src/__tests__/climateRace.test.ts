import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalysisSchema, CLIMATE_SOURCE, type ClimateSummary } from '@urban2053/shared';
import { createApp } from '../app.js';
import { loadCatalog } from '../services/catalog.js';

// Synthetic test values only; never shown to users.
const climateSummary: ClimateSummary = {
  source: CLIMATE_SOURCE, period: { start: '2016-01-01', end: '2025-12-31' },
  annual_precip_mm: 800, summer_precip_mm: 60, hottest_month_mean_max_c: 29, coldest_month_mean_min_c: 3,
  abs_min_c: -6, hot_days_over_30_per_year: 20, aridity_index: 0.8, grid_note: '~25 km ızgara, kentsel mikroklima yansımaz',
};
const geometry = { site: { type: 'Polygon', coordinates: [[[28.98, 41], [28.98035708, 41],
  [28.98035708, 41.00017966], [28.98, 41.00017966], [28.98, 41]]] }, sections: [], protected: [], excluded_intervals: [] };

describe('climate arriving after scenarios', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let base: string;
  let catalogUp = true;
  let releaseClimate: () => void = () => undefined;
  beforeAll(async () => {
    server = createApp({ env: {}, dependencies: {
      climate: () => new Promise<ClimateSummary>(resolve => { releaseClimate = () => resolve(climateSummary); }),
      catalog: async () => catalogUp ? loadCatalog()
        : { ok: false, errors: [{ code: 'CATALOG_UNAVAILABLE', message_tr: 'Kaynaklı katalog henüz hazır değil.' }] },
    } }).listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())));
  const send = (path: string, method = 'GET', body?: unknown) => fetch(base + path, { method,
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  const get = async (id: string) => AnalysisSchema.parse(await (await send('/api/analyses/' + id)).json());

  async function withScenarios() {
    const created = AnalysisSchema.parse(await (await send('/api/analyses', 'POST', {
      location: { lat: 41, lon: 28.98, label: null }, mode: 'polygon', goal: 'ecological' })).json());
    const path = '/api/analyses/' + created.id;
    expect((await send(path + '/geometry', 'PUT', { geometry, params: {}, field_measurements: [] })).status).toBe(200);
    const climate = send(path + '/climate', 'POST');           // still pending
    expect((await send(path + '/scenarios', 'POST', { goal: 'ecological', params: {} })).status).toBe(200);
    const before = await get(created.id);
    expect(before.climate).toBeNull();
    expect(before.scenarios.some(s => s.valid)).toBe(true);
    return { id: created.id, before, climate };
  }

  it('recomputes scenarios with the new climate instead of deleting them', async () => {
    catalogUp = true;
    const { id, before, climate } = await withScenarios();
    releaseClimate();
    expect((await climate).status).toBe(200);
    const after = await get(id);
    expect(after.climate).toEqual(climateSummary);
    expect(after.goal).toBe('ecological');
    expect(after.scenarios.length).toBe(before.scenarios.length);
    expect(after.scenarios.some(s => s.valid)).toBe(true);
    expect(after.plant_candidates.length).toBeGreaterThan(0);
    expect(after.plant_candidates.every(p => !p.reasons.some(r => r.startsWith('İklim verisi yok')))).toBe(true);
    expect(after.warnings).not.toContain('İklim verisi yok; bitki ve yağmur bahçesi önerilerini sahada kontrol edin.');
  });

  it('keeps the old scenarios with a warning when the recompute fails', async () => {
    catalogUp = true;
    const { id, before, climate } = await withScenarios();
    catalogUp = false;
    releaseClimate();
    expect((await climate).status).toBe(200);
    const after = await get(id);
    expect(after.climate).toEqual(climateSummary);
    expect(after.scenarios).toEqual(before.scenarios);
    expect(after.warnings.some(w => w.includes('yeniden hesaplanamadı'))).toBe(true);
  });
});
