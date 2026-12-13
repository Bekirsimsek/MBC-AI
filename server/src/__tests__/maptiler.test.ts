import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';

const satellite = {
  MAPTILER_API_KEY: 'public-test-only',
  MAPTILER_SATELLITE_ID: 'satellite-v4',
  MAPTILER_SATELLITE_TILE_SIZE: '256',
};
const hybrid = { MAPTILER_HYBRID_ID: 'hybrid-v4', MAPTILER_HYBRID_TILE_SIZE: '512' };
const satelliteLayer = {
  tilejson_url: 'https://api.maptiler.com/tiles/satellite-v4/tiles.json?key=public-test-only',
  tile_size: 256,
};

// Keep the test's loopback client separate from any provider fetch by the app.
const localFetch = fetch;
async function health(env: NodeJS.ProcessEnv, repeat = false) {
  const server = createApp({ env: { AI_PROVIDER: 'mock', ...env } }).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/health';
    const response = await localFetch(url);
    expect(response.status).toBe(200);
    const body = await response.json() as Record<string, unknown>;
    if (repeat) expect(await (await localFetch(url)).json()).toEqual(body);
    return body;
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

afterEach(() => vi.restoreAllMocks());

describe('GET /api/health public MapTiler configuration', () => {
  it('preserves the complete keyless response, including Sentinel-2, for missing or blank keys', async () => {
    const baseline = await health({});
    expect(baseline).not.toHaveProperty('maptiler');
    for (const MAPTILER_API_KEY of [undefined, '', '  ']) {
      expect(await health({ ...satellite, ...hybrid, MAPTILER_API_KEY })).toEqual(baseline);
    }
  });

  it('adds only Satellite without changing Sentinel-2 or inferring a Tiles API size suffix', async () => {
    expect(await health(satellite)).toEqual({ ...await health({}), maptiler: { satellite: satelliteLayer } });
  });

  it('exposes both layers without fetching metadata on startup or repeated requests', async () => {
    const outbound = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected network call'));
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(method =>
      vi.spyOn(console, method).mockImplementation(() => {}));
    const body = await health({ ...satellite, ...hybrid }, true);
    for (const log of logs) expect(log).not.toHaveBeenCalled();
    expect(outbound).not.toHaveBeenCalled();
    expect(body.maptiler).toEqual({
      satellite: satelliteLayer,
      hybrid: { tilejson_url: 'https://api.maptiler.com/maps/hybrid-v4/tiles.json?key=public-test-only', tile_size: 512 },
    });
  });

  it('supports an independent 256 px Hybrid Maps layer', async () => {
    const body = await health({ ...satellite, ...hybrid, MAPTILER_SATELLITE_ID: '', MAPTILER_HYBRID_TILE_SIZE: '256' });
    expect(body.maptiler).toEqual({
      hybrid: { tilejson_url: 'https://api.maptiler.com/maps/hybrid-v4/256/tiles.json?key=public-test-only', tile_size: 256 },
    });
  });

  it('omits only malformed Hybrid configuration', async () => {
    for (const override of [{ MAPTILER_HYBRID_ID: 'hybrid-v4/style.json' }, { MAPTILER_HYBRID_TILE_SIZE: '256px' }]) {
      expect((await health({ ...satellite, ...hybrid, ...override })).maptiler).toEqual({ satellite: satelliteLayer });
    }
  });

  it('does not guess missing metadata or allow arbitrary addresses, paths or query parameters', async () => {
    for (const override of [
      { MAPTILER_SATELLITE_ID: undefined }, { MAPTILER_SATELLITE_ID: 'https://evil.example/satellite-v4' },
      { MAPTILER_SATELLITE_ID: 'satellite-v4/../other' }, { MAPTILER_SATELLITE_ID: 'satellite-v4?key=other' },
      { MAPTILER_SATELLITE_TILE_SIZE: undefined }, { MAPTILER_SATELLITE_TILE_SIZE: '1024' },
      { MAPTILER_API_KEY: 'fake&key=other' },
    ]) expect(await health({ ...satellite, ...override })).not.toHaveProperty('maptiler');
  });

  it('keeps custom imagery and other credentials private and rejects reused private keys', async () => {
    const secrets = {
      GEMINI_API_KEY: 'fake-gemini', GROQ_API_KEY: 'fake-groq', SATELLITE_API_KEY: 'fake-private',
      SATELLITE_TILE_URL: 'https://private.example/{z}/{x}/{y}?key=fake-tile',
      SATELLITE_ATTRIBUTION: 'private-provider', OTHER_SECRET: 'fake-secret',
    };
    const body = await health({ ...satellite, ...secrets });
    expect(body.maptiler).toEqual({ satellite: satelliteLayer });
    expect(body).not.toHaveProperty('satellite_tile_url');
    for (const secret of Object.values(secrets)) expect(JSON.stringify(body)).not.toContain(secret);
    for (const key of [secrets.GEMINI_API_KEY, secrets.GROQ_API_KEY, secrets.SATELLITE_API_KEY]) {
      expect(await health({ ...satellite, ...secrets, MAPTILER_API_KEY: key })).not.toHaveProperty('maptiler');
    }
  });
});
