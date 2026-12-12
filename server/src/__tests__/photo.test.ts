import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AnalysisSchema, ApiErrorSchema } from '@urban2053/shared';
import { createApp } from '../app.js';
import { mockOutput, validatedAnalyzer } from '../services/ai/index.js';
import { MAX_PHOTO_BYTES } from '../services/ai/upload.js';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64');
const generate = vi.fn(async () => mockOutput);
describe('C6 photo HTTP', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let base: string;
  beforeAll(async () => {
    server = createApp({ env: {}, dependencies: { photo: validatedAnalyzer('mock', 'mock', generate),
      catalog: async () => ({ ok: true, value: { plants: [], interventions: [] }, warnings: [] }) } }).listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  async function create() {
    const response = await fetch(base + '/api/analyses', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ location: { lat: 41, lon: 29, label: null }, mode: 'corridor', goal: 'balanced' }) });
    return AnalysisSchema.parse(await response.json());
  }
  function upload(id: string, bytes: Buffer, mime = 'image/png', field = 'photo') {
    const form = new FormData();
    form.append(field, new Blob([Uint8Array.from(bytes)], { type: mime }), 'sample.png');
    return fetch(base + '/api/analyses/' + id + '/photo', { method: 'POST', body: form });
  }
  async function error(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(ApiErrorSchema.parse(await response.json()).error.code).toBe(code);
  }
  it('accepts a photo, saves only labelled output and preserves manual area type', async () => {
    const a = await create();
    const patch = await fetch(base + '/api/analyses/' + a.id + '/observations', { method: 'PATCH',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ area_type: 'street' }) });
    await patch.json();
    const response = await upload(a.id, png);
    expect(response.status).toBe(200);
    const photo = await response.json();
    expect(photo).toMatchObject({ status: 'ok', model: 'mock' });
    const saved = AnalysisSchema.parse(await (await fetch(base + '/api/analyses/' + a.id)).json());
    expect(saved.photo).toEqual(photo);
    expect(saved.area_type).toEqual({ value: 'street', source: 'user', confirmed: true });
    expect(JSON.stringify(saved)).not.toContain(png.toString('base64'));
  });
  it('rejects missing analysis, wrong field, invalid bytes and MIME', async () => {
    const a = await create();
    const calls = generate.mock.calls.length;
    await error(await upload('missing', png), 404, 'ANALYSIS_NOT_FOUND');
    await error(await upload(a.id, png, 'image/png', 'wrong'), 400, 'PHOTO_REQUIRED');
    await error(await upload(a.id, Buffer.from('fake')), 415, 'INVALID_PHOTO_TYPE');
    await error(await upload(a.id, png, 'image/gif'), 415, 'INVALID_PHOTO_TYPE');
    expect(generate.mock.calls.length).toBe(calls);
  });
  it('rejects photos above 8 MB', async () => {
    const a = await create();
    await error(await upload(a.id, Buffer.alloc(MAX_PHOTO_BYTES + 1)), 413, 'PHOTO_TOO_LARGE');
  });
  it('returns HTTP 200 with failed status after invalid AI responses', async () => {
    const a = await create();
    // A provider may return invalid JSON at runtime despite its static mock type.
    generate.mockResolvedValueOnce({ ...mockOutput, unknowns: null as unknown as string[] });
    generate.mockResolvedValueOnce({ ...mockOutput, unknowns: null as unknown as string[] });
    const response = await upload(a.id, png);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'failed' });
    const saved = AnalysisSchema.parse(await (await fetch(base + '/api/analyses/' + a.id)).json());
    expect(saved.photo?.status).toBe('failed');
    expect(saved.warnings.length).toBeGreaterThan(0);
  });
});
