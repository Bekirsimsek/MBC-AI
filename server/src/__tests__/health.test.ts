import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONTRACT_VERSION, SATELLITE_ATTRIBUTION_TR, SATELLITE_TILE_URL } from '@urban2053/shared';
import { createApp } from '../app.js';

describe('GET /api/health', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl = '';
  beforeAll(async () => {
    server = createApp({ env: { AI_PROVIDER: 'mock' } }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    baseUrl = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  it('returns ok, contract version, configuration flags and the open satellite layer without secrets', async () => {
    const res = await fetch(baseUrl + '/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, contract_version: CONTRACT_VERSION,
      ai_configured: false, ai_mode: 'mock', satellite_configured: true, earth_data: true,
      satellite_tile_url: SATELLITE_TILE_URL, satellite_attribution: SATELLITE_ATTRIBUTION_TR, satellite_max_native_zoom: 14 });
  });
  it('reports photo analysis as off when gemini has no key', async () => {
    const off = createApp({ env: { AI_PROVIDER: 'gemini' } }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => off.once('listening', () => resolve()));
    const body = await (await fetch('http://127.0.0.1:' + (off.address() as AddressInfo).port + '/api/health')).json();
    await new Promise<void>((resolve) => off.close(() => resolve()));
    expect(body).toMatchObject({ ai_configured: false, ai_mode: 'off' });
  });
});
