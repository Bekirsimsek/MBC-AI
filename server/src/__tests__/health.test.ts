import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONTRACT_VERSION } from '@urban2053/shared';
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
  it('returns ok, contract version and configuration flags without secrets', async () => {
    const res = await fetch(baseUrl + '/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, contract_version: CONTRACT_VERSION,
      ai_configured: false, satellite_configured: false });
  });
});
