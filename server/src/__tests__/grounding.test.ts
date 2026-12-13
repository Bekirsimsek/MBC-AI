import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AnalysisSchema, EarthFactsResultSchema, SatelliteResultSchema, adviceFacts, summarizeNdvi, type SatelliteRequest } from '@urban2053/shared';
import fixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import { mockOutput, validatedAnalyzer } from '../services/ai/index.js';
import { validatedAdviceWriter } from '../services/ai/advice.js';
import { createSatelliteReader, createSatelliteService, mockSatelliteReading, validatedSatelliteReader } from '../services/satellite.js';
import { createNdviSource, createSoilSource, PC_STATS_URL, PC_STAC_URL, SOILGRIDS_URL } from '../services/earthData.js';

const png = { bytes: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64'), mime: 'image/png' as const };
const jpeg = { bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]), mime: 'image/jpeg' as const };
const tmp = () => mkdtemp(join(tmpdir(), 'ground-'));
const d = 40 / 111320;
const req: SatelliteRequest = { polygon: { type: 'Polygon', coordinates: [[[29, 41], [29 + d, 41], [29 + d, 41 + d], [29, 41 + d], [29, 41]]] }, land_use_tr: 'Ağaçlandırma', photo_notes_tr: [] };
const stats = { mean: 0.08, median: 0.07, valid_pixels: 50, percentile_2: 0.03, percentile_98: 0.2 };

describe('photo analysis evidence rules', () => {
  it('retries with the reasons, then keeps only grounded claims instead of failing', async () => {
    const bad = { ...mockOutput, observations: [{ class: 'tree', description: '4 ağaç görünüyor.', certainty: 'high' }],
      width_estimates: { sidewalk_m: 10, road_m: 6, basis: 'tahmin' } };
    const generate = vi.fn(async (_i: unknown, _p: string) => bad);
    const result = await validatedAnalyzer('gemini', 'g', generate).analyze(png, []);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1]![1]).toContain('Düzeltilmesi gerekenler');
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.observations).toEqual([]);
    expect(result.width_estimates).toMatchObject({ sidewalk_m: null, road_m: null });
    expect(result.unknowns.join(' ')).toContain('çıkarıldı');
  });
});

describe('advice evidence rules', () => {
  const facts = adviceFacts(AnalysisSchema.parse(fixture))!;
  it('rejects a plant that was not recommended and passes the reason to the retry', async () => {
    const generate = vi.fn(async (_p: string) => ({ comment: 'Yorum.', recommendations: [{ text: 'Kaldırıma palmiye dikin.', basis: 'general' }] }));
    const advice = await validatedAdviceWriter('gemini', 'g', generate).write(facts);
    expect(advice.source).toBe('rules');
    expect(generate.mock.calls[1]![0]).toContain('palmiye');
    expect(advice.recommendations_basis).toHaveLength(advice.recommendations_tr.length);
  });
});

describe('satellite reading checked against measured NDVI', () => {
  const ndvi = async () => summarizeNdvi(stats, { id: 'S2', datetime: '2026-09-12T00:00:00Z', cloud_pct: 1 });
  const soil = async () => ({ status: 'no_data' as const, clay_pct: null, sand_pct: null, silt_pct: null, ph: null, organic_carbon_g_per_kg: null, texture: null, texture_tr: null, ph_class_tr: null, depth_label: '0–30 cm', note_tr: 'yok', source_tr: 's', source_url: 'u' });
  const green = { ...mockSatelliteReading, land_cover: [{ kind: 'trees' as const, where_tr: 'Alanın tamamı ağaçlık.' }], certainty: 'high' as const };
  it('gives NDVI and soil to the model, retries a contradiction once, then lowers the certainty', async () => {
    const calls: string[] = [];
    const reader = validatedSatelliteReader('gemini', 't', async (_i, prompt, facts) => { calls.push(prompt + '\n' + facts); return green; });
    const result = SatelliteResultSchema.parse(await createSatelliteService(async () => jpeg, reader, await tmp(), { ndvi, soil }).check(req));
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('NDVI');
    expect(calls[1]).toContain('Düzeltilmesi gereken');
    expect(result.reading?.certainty).toBe('low');
    expect(result.checks_tr?.[0]).toContain('Uydu ölçümü esas alınmalı');
    expect(result.ndvi?.class).toBe('bare');
    expect(result.soil?.status).toBe('no_data');
  });
  it('accepts a reading that fits the measurement on the first try', async () => {
    const reader = validatedSatelliteReader('gemini', 't', async () => ({ ...green, land_cover: [{ kind: 'bare_soil' as const, where_tr: 'Ortada çıplak toprak.' }] }));
    const result = await createSatelliteService(async () => jpeg, reader, await tmp(), { ndvi, soil }).check(req);
    expect(result?.reading?.certainty).toBe('high');
    expect(result?.checks_tr).toEqual([]);
  });
  it('still works when the measurements fail', async () => {
    const reader = validatedSatelliteReader('gemini', 't', async () => green);
    const result = await createSatelliteService(async () => jpeg, reader, await tmp(), { ndvi: async () => { throw new Error('x'); }, soil: async () => { throw new Error('x'); } }).check(req);
    expect(result).toMatchObject({ status: 'ok', reading_source: 'ai', ndvi: null, soil: null });
  });
  it('gives NDVI and soil alone, without an image or an AI reading', async () => {
    const fetchImage = vi.fn(async () => jpeg);
    const read = vi.fn();
    const service = createSatelliteService(fetchImage, { ...createSatelliteReader({ AI_PROVIDER: 'mock' }), read }, await tmp(), { ndvi, soil });
    const facts = EarthFactsResultSchema.parse(await service.earth!({ polygon: req.polygon }));
    expect(facts.ndvi?.class).toBe('bare');
    expect(facts.soil?.status).toBe('no_data');
    expect(fetchImage).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    const D = 0.05;
    expect(await service.earth!({ polygon: { type: 'Polygon', coordinates: [[[29, 41], [29 + D, 41], [29 + D, 41 + D], [29, 41 + D], [29, 41]]] } })).toBeNull();
  });
});

describe('earth data sources', () => {
  it('finds the least cloudy scene, then asks for NDVI statistics inside the area, and caches', async () => {
    const fetcher = vi.fn(async (url: string, _init?: RequestInit) => url === PC_STAC_URL
      ? Response.json({ features: [{ id: 'S2B_X', properties: { datetime: '2026-06-01T08:00:00Z', 'eo:cloud_cover': 0.5 } }] })
      : Response.json({ properties: { statistics: { '(B08-B04)/(B08+B04)': { ...stats, mean: 0.65, median: 0.66 } } } }));
    const source = createNdviSource({ fetcher: fetcher as unknown as typeof fetch, directory: await tmp(), now: () => new Date('2026-12-13T00:00:00Z'), log: () => {} });
    const result = await source(req.polygon);
    expect(result).toMatchObject({ status: 'ok', class: 'dense', scene_date: '2026-06-01' });
    const search = JSON.parse(String(fetcher.mock.calls[0]![1]!.body));
    expect(search).toMatchObject({ collections: ['sentinel-2-l2a'], limit: 1, query: { 'eo:cloud_cover': { lt: 10 } } });
    expect(search.datetime).toBe('2025-12-13T00:00:00Z/2026-12-13T00:00:00Z');
    expect(String(fetcher.mock.calls[1]![0])).toContain(PC_STATS_URL);
    expect(String(fetcher.mock.calls[1]![0])).toContain('item=S2B_X');
    await source(req.polygon);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('answers unavailable on HTTP errors, empty searches and network failures', async () => {
    const dir = await tmp();
    const opts = { directory: dir, log: () => {} };
    expect((await createNdviSource({ ...opts, fetcher: (async () => new Response('', { status: 503 })) as unknown as typeof fetch })(req.polygon)).status).toBe('unavailable');
    expect((await createNdviSource({ ...opts, fetcher: (async () => Response.json({ features: [] })) as unknown as typeof fetch })(req.polygon)).note_tr).toContain('bulunamadı');
    expect((await createNdviSource({ ...opts, fetcher: (async () => { throw new Error('net'); }) as unknown as typeof fetch })(req.polygon)).status).toBe('unavailable');
    expect((await createSoilSource({ ...opts, fetcher: (async () => { throw new Error('net'); }) as unknown as typeof fetch })({ lat: 41, lon: 29 })).status).toBe('unavailable');
  });
  it('queries SoilGrids once for the 0–30 cm layers and caches the summary', async () => {
    const layer = (name: string, v: number) => ({ name, unit_measure: { d_factor: 10 }, depths: ['0-5cm', '5-15cm', '15-30cm'].map((label) => ({ label, values: { mean: v } })) });
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ properties: { layers: [layer('clay', 200), layer('sand', 400), layer('silt', 400), layer('phh2o', 70), layer('soc', 100)] } }));
    const source = createSoilSource({ fetcher: fetcher as unknown as typeof fetch, directory: await tmp(), log: () => {} });
    expect(await source({ lat: 41.0001, lon: 29.0001 })).toMatchObject({ status: 'ok', texture: 'loam', ph: 7 });
    const url = String(fetcher.mock.calls[0]![0]);
    expect(url.startsWith(SOILGRIDS_URL)).toBe(true);
    expect(url).toContain('depth=15-30cm');
    expect(url).toContain('property=clay');
    await source({ lat: 41.0002, lon: 29.0002 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
