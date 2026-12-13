import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AdviceSchema, AnalysisSchema, adviceFacts } from '@urban2053/shared';
import fixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import { createApp } from '../app.js';
import { createAdviceWriter, geminiAdviceWriter, rulesAdviceWriter, validatedAdviceWriter } from '../services/ai/advice.js';

const facts = adviceFacts(AnalysisSchema.parse(fixture), { place_label: 'Kale Sokak' })!;
const good = { comment: 'Kaldırım yönetmeliğin istediği genişlikte; direk yürüme alanının dışında kalmalı.', recommendations: [{ text: 'Engelsiz yürüme alanını koruyun.', basis: 'regulation' as const }] };

describe('street advice writer', () => {
  it('accepts plain text from the model', async () => {
    const advice = await validatedAdviceWriter('gemini', 'g', async () => good).write(facts);
    expect(advice).toEqual({ source: 'ai', model: 'g', comment_tr: good.comment, recommendations_tr: ['Engelsiz yürüme alanını koruyun.'], recommendations_basis: ['regulation'], fallback_reason_tr: null });
  });

  it('passes unknown widths, unverified standards and photo uncertainties to the model', async () => {
    const generate = vi.fn(async (_prompt: string, _facts: string) => good);
    await validatedAdviceWriter('gemini', 'test', generate).write({
      ...facts, street_use_verified: false,
      sidewalk: { ...facts.sidewalk, sidewalk_min_m: null },
      photo: { ...facts.photo, unknowns: ['Yer altı hatları bilinmiyor'] },
    });
    const [prompt, input] = generate.mock.calls[0]!;
    expect(prompt).toContain('uygun veya uygunsuz olduğunu kesin söyleme');
    expect(input).toContain('ölçüye dayalı uygunluk kararı verilemez');
    expect(input).toContain('resmi ek ile karşılaştırılmamış');
    expect(input).toContain('Yer altı hatları bilinmiyor');
  });

  it('rejects an answer with a number, retries once, then falls back to the labelled rules', async () => {
    const generate = vi.fn().mockResolvedValueOnce({ ...good, comment: 'Kaldırım 2 m.' }).mockResolvedValueOnce(good);
    expect((await validatedAdviceWriter('groq', 'q', generate).write(facts)).source).toBe('ai');
    expect(generate).toHaveBeenCalledTimes(2);
    const always = vi.fn(async () => ({ ...good, recommendations: [{ text: '3 ağaç dikin.', basis: 'regulation' as const }] }));
    const fallback = await validatedAdviceWriter('groq', 'q', always).write(facts);
    expect(fallback).toMatchObject({ source: 'rules', model: null });
    expect(fallback.fallback_reason_tr).toContain('kurallara uymadı');
    expect(always).toHaveBeenCalledTimes(2);
  });

  it('falls back to rules without a key and labels mock text', async () => {
    expect((await createAdviceWriter({}).write(facts))).toMatchObject({ source: 'rules', fallback_reason_tr: expect.stringContaining('anahtarı tanımlı olmadığı') });
    expect((await createAdviceWriter({ AI_PROVIDER: 'gemini' }).write(facts)).source).toBe('rules');
    const mock = await createAdviceWriter({ AI_PROVIDER: 'mock' }).write(facts);
    expect(mock.source).toBe('mock');
    expect(mock.comment_tr).toContain('Deneme metni');
  });

  it('sends only the facts as text to Gemini, with the key in a header', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(good) }] } }] })));
    const advice = await geminiAdviceWriter('secret', 'gemini-2.5-flash', fetcher as unknown as typeof fetch).write(facts);
    expect(advice.source).toBe('ai');
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain('secret');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('secret');
    expect(String(init.body)).toContain('Yer: Kale Sokak.');
    expect(String(init.body)).not.toMatch(/"(number|integer)"/);
  });
});

describe('POST /api/analyses/:id/advice', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let base: string;
  beforeAll(async () => {
    server = createApp({ env: {}, dependencies: { climate: async () => null, advice: rulesAdviceWriter() } }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/analyses';
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))));
  const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const P = (x: number, y: number): [number, number] => [29 + x / (111320 * Math.cos((41 * Math.PI) / 180)), 41 + y / 111320];

  it('writes advice for a drawn street and refuses a missing record, a missing drawing and a vacant lot', async () => {
    expect((await post('/missing/advice', {})).status).toBe(404);
    const created = AnalysisSchema.parse(await (await post('', { location: { lat: 41, lon: 29, label: null }, mode: 'corridor', goal: 'balanced' })).json());
    expect((await post('/' + created.id + '/advice', {})).status).toBe(409);
    const site = { type: 'LineString', coordinates: [P(0, 0), P(30, 0)] };
    const put = await fetch(base + '/' + created.id + '/geometry', { method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geometry: { site, sections: [], protected: [], excluded_intervals: [] }, params: {}, field_measurements: [] }) });
    expect(put.status).toBe(200);
    expect((await post('/' + created.id + '/advice', { place_label: 1 })).status).toBe(400);
    const response = await post('/' + created.id + '/advice', { place_label: 'Kale Sokak, Merkez', street_use_evidence: null });
    expect(response.status).toBe(200);
    const advice = AdviceSchema.parse(await response.json());
    expect(advice.source).toBe('rules');
    expect(advice.comment_tr).toContain('Kale Sokak, Merkez için bölge "Konut bölgesi" olarak alındı.');
    const lot = AnalysisSchema.parse(await (await post('', { location: { lat: 41, lon: 29, label: null }, mode: 'polygon', goal: 'balanced' })).json());
    const lotSite = { type: 'Polygon', coordinates: [[P(0, 0), P(20, 0), P(20, 20), P(0, 20), P(0, 0)]] };
    await fetch(base + '/' + lot.id + '/geometry', { method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geometry: { site: lotSite, sections: [], protected: [], excluded_intervals: [] }, params: {}, field_measurements: [] }) });
    expect((await post('/' + lot.id + '/advice', {})).status).toBe(422);
  });
});
