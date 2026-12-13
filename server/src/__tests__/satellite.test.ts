import type { AddressInfo } from 'node:net';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SatelliteResultSchema, type SatelliteRequest } from '@urban2053/shared';
import { createApp } from '../app.js';
import {
  createSatelliteReader, createSatelliteService, eoxImageFetcher, mockSatelliteReading, validatedSatelliteReader,
  type FetchImage,
} from '../services/satellite.js';

const d = 40 / 111320;
const req: SatelliteRequest = {
  polygon: { type: 'Polygon', coordinates: [[[29, 41], [29 + d, 41], [29 + d, 41 + d], [29, 41 + d], [29, 41]]] },
  land_use_tr: 'Ağaçlandırma', photo_notes_tr: ['Sol tarafta çıplak toprak'],
};
const jpeg = { bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]), mime: 'image/jpeg' as const };
const tmp = () => mkdtemp(join(tmpdir(), 'sat-'));

describe('satellite service', () => {
  it('asks EOX for one image, returns it with the outline and a labelled mock reading', async () => {
    const urls: string[] = [];
    const fetchImage: FetchImage = async (url) => { urls.push(url); return jpeg; };
    const service = createSatelliteService(fetchImage, createSatelliteReader({ AI_PROVIDER: 'mock' }), await tmp());
    const result = SatelliteResultSchema.parse(await service.check(req));
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('tiles.maps.eox.at/wms');
    expect(result).toMatchObject({ status: 'ok', reading_source: 'mock', detail: 'low', reading: mockSatelliteReading });
    expect(result.image!.data_url).toMatch(/^data:image\/jpeg;base64,/);
    expect(result.attribution_tr).toContain('Copernicus Sentinel');
    // Second call is served from the cache.
    await service.check(req);
    expect(urls).toHaveLength(1);
  });
  it('gives the model pixel boundaries and distinguishes a future use from existing land cover', async () => {
    const calls: { prompt: string; facts: string }[] = [];
    const reader = validatedSatelliteReader('gemini', 'test', async (_image, prompt, facts) => {
      calls.push({ prompt, facts });
      return mockSatelliteReading;
    });
    const service = createSatelliteService(async () => jpeg, reader, await tmp());
    const result = await service.check(req);
    expect(result?.reading_source).toBe('ai');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.prompt).toContain('gelecekteki hedefidir');
    expect(calls[0]!.prompt).toContain('cannot_tell');
    expect(calls[0]!.facts).toContain('İncelenecek sınırın piksel köşeleri');
    expect(calls[0]!.facts).toContain('512 x 512');
    expect(calls[0]!.facts).toContain('Görüntü ayrıntısı: düşük');
    expect(calls[0]!.facts).toContain('Ağaçlandırma');
  });
  it('shows the image without a reading when no AI key is set', async () => {
    const service = createSatelliteService(async () => jpeg, createSatelliteReader({ AI_PROVIDER: 'gemini' }), await tmp());
    expect(await service.check(req)).toMatchObject({ status: 'ok', reading: null, reading_source: 'off' });
  });
  it('reports a failed image honestly', async () => {
    const service = createSatelliteService(async () => null, createSatelliteReader({ AI_PROVIDER: 'mock' }), await tmp());
    expect(await service.check(req)).toMatchObject({ status: 'failed', image: null, message_tr: expect.stringContaining('alınamadı') });
  });
  it('drops a reading that holds a number', async () => {
    const reader = validatedSatelliteReader('gemini', 'test', async () => ({ ...mockSatelliteReading, summary_tr: 'Alanın yüzde 60 kadarı toprak.' }));
    expect(await reader.read(jpeg, [])).toEqual({ reading: null, source: 'failed' });
  });
  it('keeps only image responses from the tile server', async () => {
    const html = eoxImageFetcher(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    expect(await html('https://x')).toBeNull();
    const img = eoxImageFetcher(async () => new Response(jpeg.bytes, { headers: { 'content-type': 'image/jpeg' } }));
    expect(await img('https://x')).toMatchObject({ mime: 'image/jpeg' });
  });
});

describe('POST /api/satellite', () => {
  it('validates the area and refuses a lot wider than 3 km', async () => {
    const satellite = createSatelliteService(async () => jpeg, createSatelliteReader({ AI_PROVIDER: 'mock' }), await tmp());
    const server = createApp({ env: { AI_PROVIDER: 'mock' }, satellite }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/satellite';
    const post = (body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    try {
      expect((await post(req)).status).toBe(200);
      expect((await post({ polygon: null })).status).toBe(400);
      const D = 0.05;
      const big = await post({ ...req, polygon: { type: 'Polygon', coordinates: [[[29, 41], [29 + D, 41], [29 + D, 41 + D], [29, 41 + D], [29, 41]]] } });
      expect(big.status).toBe(400);
      expect(await big.json()).toMatchObject({ error: { code: 'AREA_TOO_LARGE' } });
      const earth = await fetch(url + '/earth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ polygon: req.polygon }) });
      expect(earth.status).toBe(200);
      expect(await earth.json()).toMatchObject({ ndvi: { status: 'unavailable' } });
      expect((await fetch(url + '/earth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(400);
    } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
  });
});
