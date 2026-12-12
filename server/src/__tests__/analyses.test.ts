import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AnalysisSchema, ApiErrorSchema, type Measurement, type computeMeasurements, type buildScenarios } from '@urban2053/shared';
import { createApp } from '../app.js';

const measurement: Measurement = {
  key: 'corridor_length', value: 20, unit: 'm', method: 'map', source: 'Test fixture',
  uncertainty: null, conflict_with: [],
};
const measure = vi.fn<typeof computeMeasurements>(() => ({
  ok: true, value: { measurements: [measurement] }, warnings: [],
}));
const scenarios = vi.fn<typeof buildScenarios>(() => ({ ok: true, value: { scenarios: [] }, warnings: [] }));
const location = { lat: 41.2, lon: 32.6, label: 'Test alanı' };
const input = { location, mode: 'corridor', goal: 'balanced' };
const geometry = {
  site: { type: 'LineString', coordinates: [[32.6, 41.2], [32.6002, 41.2]] },
  sections: [
    { type: 'LineString', coordinates: [[32.6, 41.2], [32.6, 41.20002]] },
    { type: 'LineString', coordinates: [[32.6002, 41.2], [32.6002, 41.20002]] },
  ], protected: [], excluded_intervals: [],
};

describe('C5 analysis HTTP core', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl: string;
  beforeAll(async () => {
    server = createApp({ env: {}, dependencies: { measure, scenarios,
      climate: async () => null, catalog: async () => ({ ok: true, value: { plants: [], interventions: [] }, warnings: [] }),
    }, geocode: Object.assign(async (q: string) => q === 'Karabük' ? [location] : null, { reverse: async (lat: number) => lat > 0 ? 'Merkez, Karabük' : null, streetInfo: async (lat: number) => lat > 0 ? { label: 'Kale Sokak, Merkez, Karabük', street_use: 'residential' as const, street_use_evidence: 'Tıkladığınız yer haritada apartman olarak işaretli.' } : null }) }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    baseUrl = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  function send(path: string, method: string, body: unknown) {
    return fetch(baseUrl + path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  }
  async function create() {
    const res = await send('/api/analyses', 'POST', input);
    expect(res.status).toBe(201);
    return AnalysisSchema.parse(await res.json());
  }
  async function errorCode(res: Response, status: number, code: string) {
    expect(res.status).toBe(status);
    expect(ApiErrorSchema.parse(await res.json()).error.code).toBe(code);
  }
  it('creates and retrieves a validated analysis', async () => {
    const a = await create();
    expect(a.geometry).toBeNull();
    expect(a.climate).toBeNull();
    expect(a.is_demo).toBe(false);
    const res = await fetch(baseUrl + '/api/analyses/' + a.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(a);
  });
  it('rejects invalid create payload and missing analysis', async () => {
    await errorCode(await send('/api/analyses', 'POST', { ...input, location: { ...location, lat: 100 } }), 400, 'INVALID_REQUEST');
    await errorCode(await fetch(baseUrl + '/api/analyses/missing'), 404, 'ANALYSIS_NOT_FOUND');
  });
  it('uses shared measurements and retains field input for recalculation', async () => {
    const a = await create();
    const field_measurements = [{ key: 'sidewalk_width_min', value: 2.6, unit: 'm', note: 'Test' }];
    const res = await send('/api/analyses/' + a.id + '/geometry', 'PUT', { geometry, params: {}, field_measurements });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ measurements: [measurement], warnings: [] });
    expect(measure).toHaveBeenLastCalledWith(geometry, 'corridor', a.params, field_measurements);
    const plan = await send('/api/analyses/' + a.id + '/scenarios', 'POST', { goal: 'ecological', params: { pedestrian_clear_m: 2 } });
    expect(plan.status).toBe(200);
    expect(measure).toHaveBeenLastCalledWith(geometry, 'corridor', { ...a.params, pedestrian_clear_m: 2 }, field_measurements);
    expect(scenarios).toHaveBeenCalled();
  });
  it('rejects invalid geometry and scenarios without geometry', async () => {
    const a = await create();
    await errorCode(await send('/api/analyses/' + a.id + '/geometry', 'PUT', { geometry: {}, params: {}, field_measurements: [] }), 422, 'INVALID_GEOMETRY');
    await errorCode(await send('/api/analyses/' + a.id + '/scenarios', 'POST', { goal: 'balanced', params: {} }), 409, 'GEOMETRY_REQUIRED');
  });
  it('allows user area type correction and validates corrections', async () => {
    const a = await create();
    const res = await send('/api/analyses/' + a.id + '/observations', 'PATCH', { area_type: 'street' });
    expect(res.status).toBe(200);
    expect(AnalysisSchema.parse(await res.json()).area_type).toEqual({ value: 'street', source: 'user', confirmed: true });
    await errorCode(await send('/api/analyses/' + a.id + '/observations', 'PATCH', { area_type: 'bad' }), 400, 'INVALID_REQUEST');
  });
  it('records a warning and returns null on climate failure', async () => {
    const a = await create();
    const res = await send('/api/analyses/' + a.id + '/climate', 'POST', {});
    expect(res.status).toBe(200);
    expect(await res.json()).toBeNull();
    const saved = AnalysisSchema.parse(await (await fetch(baseUrl + '/api/analyses/' + a.id)).json());
    expect(saved.climate).toBeNull();
    expect(saved.warnings).not.toHaveLength(0);
    await errorCode(await send('/api/analyses/missing/climate', 'POST', {}), 404, 'ANALYSIS_NOT_FOUND');
  });
  it('rejects missing photo uploads and missing records', async () => {
    const a = await create();
    const res = await send('/api/analyses/' + a.id + '/photo', 'POST', {});
    await errorCode(res, 400, 'PHOTO_REQUIRED');
    await errorCode(await send('/api/analyses/missing/photo', 'POST', {}), 404, 'ANALYSIS_NOT_FOUND');
  });
  it('serves catalog responses and geocodes through injected services', async () => {
    for (const kind of ['plants', 'interventions']) {
      const res = await fetch(baseUrl + '/api/catalog/' + kind);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual([]);
    }
    const res = await fetch(baseUrl + '/api/geocode?q=' + encodeURIComponent('Karabük'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([location]);
    await errorCode(await fetch(baseUrl + '/api/geocode?q=x'), 400, 'INVALID_QUERY');
    await errorCode(await fetch(baseUrl + '/api/geocode?q=missing'), 503, 'GEOCODE_UNAVAILABLE');
    expect(await (await fetch(baseUrl + '/api/geocode/reverse?lat=41.2&lon=32.6')).json()).toEqual({ label: 'Merkez, Karabük' });
    await errorCode(await fetch(baseUrl + '/api/geocode/reverse?lat=abc&lon=1'), 400, 'INVALID_POINT');
    await errorCode(await fetch(baseUrl + '/api/geocode/reverse?lat=-1&lon=1'), 503, 'REVERSE_GEOCODE_UNAVAILABLE');
    expect(await (await fetch(baseUrl + '/api/geocode/reverse?lat=41.2&lon=32.6&detail=street')).json()).toMatchObject({ label: 'Kale Sokak, Merkez, Karabük', street_use: 'residential' });
    await errorCode(await fetch(baseUrl + '/api/geocode/reverse?lat=-1&lon=1&detail=street'), 503, 'REVERSE_GEOCODE_UNAVAILABLE');
  });
  it('rejects obstacle corrections without a successful photo analysis', async () => {
    const a = await create();
    await errorCode(await send('/api/analyses/' + a.id + '/observations', 'PATCH', { obstacles_added: ['Test'] }), 409, 'PHOTO_REQUIRED');
  });
  it('rejects invalid scenario preferences after valid geometry has been saved', async () => {
    const a = await create();
    const saved = await send('/api/analyses/' + a.id + '/geometry', 'PUT', { geometry, params: {}, field_measurements: [] });
    expect(saved.status).toBe(200);
    await saved.json();
    await errorCode(await send('/api/analyses/' + a.id + '/scenarios', 'POST', { goal: 'invalid', params: {} }), 400, 'INVALID_REQUEST');
  });
  it('returns the common error envelope for malformed JSON and unknown routes', async () => {
    await errorCode(await fetch(baseUrl + '/api/analyses', { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: '{' }), 400, 'INVALID_JSON');
    await errorCode(await fetch(baseUrl + '/api/missing'), 404, 'NOT_FOUND');
  });
});
