import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalysisSchema, CLIMATE_SOURCE, type Analysis, type ClimateSummary } from '@urban2053/shared';
import { createApp } from '../app.js';
import { mockOutput, validatedAnalyzer, type PhotoAnalyzer } from '../services/ai/index.js';

/**
 * Scenario simulation matrix (end-to-end through the real API, shared engines and sourced catalog).
 * Climate profiles and AI answers are SYNTHETIC test inputs, never shown to users and not real site data.
 * Every case is checked against the same invariants; selected cases also pin the expected outcome.
 */
const climateOf = (o: Partial<ClimateSummary>): ClimateSummary => ({
  source: CLIMATE_SOURCE, period: { start: '2016-01-01', end: '2025-12-31' }, annual_precip_mm: 700, summer_precip_mm: 60,
  hottest_month_mean_max_c: 29, coldest_month_mean_min_c: 3, abs_min_c: -6, hot_days_over_30_per_year: 20, aridity_index: 0.8,
  grid_note: '~25 km ızgara (sentetik test)', ...o,
});
const CLIMATES = {
  none: null,
  mild: climateOf({}),
  cold: climateOf({ abs_min_c: -32, coldest_month_mean_min_c: -14 }),
  hotDry: climateOf({ abs_min_c: 0, hottest_month_mean_max_c: 38, hot_days_over_30_per_year: 120, aridity_index: 0.25, annual_precip_mm: 250, summer_precip_mm: 5 }),
  partialNull: climateOf({ abs_min_c: null, aridity_index: null, annual_precip_mm: null }),
} satisfies Record<string, ClimateSummary | null>;
type ClimateName = keyof typeof CLIMATES;
const AI = {
  ok: async () => mockOutput,
  fail: async () => { throw new Error('offline'); },
  misclass: async () => ({ ...mockOutput, area_type: { value: 'avenue', certainty: 'high', evidence: 'test' },
    obstacles: [{ type: 'pole', description: 'Direk', blocks_pedestrians: 'yes' }] }),
  outsideCatalog: async () => ({ ...mockOutput, recommended_interventions: [{ intervention_id: 'fountain', rationale: 'r', conditions: [] }] }),
};
type AiName = keyof typeof AI;

let climateNow: ClimateSummary | null = null;
let aiNow: AiName = 'ok';
const photo: PhotoAnalyzer = { name: 'gemini', analyze: (img, ids) => validatedAnalyzer('gemini', 'test-model', async () => AI[aiNow]()).analyze(img, ids) };
let server: ReturnType<ReturnType<typeof createApp>['listen']>;
let base = '';
beforeAll(async () => {
  server = createApp({ env: {}, dependencies: { climate: async () => climateNow, photo } }).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api';
});
afterAll(() => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))));

const send = async (method: string, path: string, body?: unknown): Promise<[number, any]> => {
  const res = await fetch(base + path, { method, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  const text = await res.text();
  return [res.status, text ? JSON.parse(text) : null];
};
const LAT = 41, LON = 29, M_LAT = 1 / 111320, M_LON = 1 / (111320 * Math.cos((LAT * Math.PI) / 180));
const P = (x: number, y: number): [number, number] => [LON + x * M_LON, LAT + y * M_LAT];
const rect = (x: number, y: number, w: number, h: number) => ({ type: 'Polygon', coordinates: [[P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)]] });
const line = (l: number) => ({ type: 'LineString', coordinates: [P(0, 0), P(l, 0)] });
const section = (x: number, w: number) => ({ type: 'LineString', coordinates: [P(x, 0), P(x, w)] });
const corridor = (l: number, w1: number, w2 = w1, excluded: unknown[] = []) =>
  ({ site: line(l), sections: [section(l * 0.25, w1), section(l * 0.75, w2)], protected: [], excluded_intervals: excluded });
const lot = (site: unknown, protectedAreas: unknown[] = []) => ({ site, sections: [], protected: protectedAreas, excluded_intervals: [] });
const field = (key: string, value: number, unit = key.includes('area') ? 'm2' : 'm') => ({ key, value, unit, note: null });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64');

type Case = {
  name: string; mode: 'corridor' | 'polygon'; geometry: unknown; field?: unknown[]; params?: Record<string, unknown>;
  goal?: 'balanced' | 'ecological' | 'social'; climate?: ClimateName; climateAfter?: boolean; ai?: AiName | null; correct?: string;
  rerun?: { geometry: unknown; field?: unknown[] };
  expect: { geometryStatus?: number; valid?: number; message?: RegExp; check?: (a: Analysis) => void };
};

async function simulate(c: Case): Promise<{ status: number; message?: string; analysis?: Analysis }> {
  climateNow = null; aiNow = c.ai ?? 'ok';
  const [, created] = await send('POST', '/analyses', { location: { lat: LAT, lon: LON, label: null }, mode: c.mode, goal: c.goal ?? 'balanced' });
  const path = '/analyses/' + created.id;
  const [status, geo] = await send('PUT', path + '/geometry', { geometry: c.geometry, params: c.params ?? {}, field_measurements: c.field ?? [] });
  if (status !== 200) return { status, message: geo.error.message_tr };
  if (c.ai !== null) {
    const form = new FormData(); form.append('photo', new Blob([Uint8Array.from(png)], { type: 'image/png' }), 'a.png');
    expect((await fetch(base + path + '/photo', { method: 'POST', body: form })).status).toBe(200);
  }
  if (c.correct) expect((await send('PATCH', path + '/observations', { area_type: c.correct }))[0]).toBe(200);
  if (!c.climateAfter) { climateNow = CLIMATES[c.climate ?? 'none']; await send('POST', path + '/climate'); }
  const [scenarioStatus] = await send('POST', path + '/scenarios', { goal: c.goal ?? 'balanced', params: c.params ?? {} });
  expect(scenarioStatus).toBe(200);
  if (c.climateAfter) { climateNow = CLIMATES[c.climate ?? 'mild']; await send('POST', path + '/climate'); }
  if (c.rerun) {
    expect((await send('PUT', path + '/geometry', { geometry: c.rerun.geometry, params: {}, field_measurements: c.rerun.field ?? [] }))[0]).toBe(200);
    expect((await send('POST', path + '/scenarios', { goal: c.goal ?? 'balanced', params: c.params ?? {} }))[0]).toBe(200);
  }
  return { status: 200, analysis: AnalysisSchema.parse((await send('GET', path))[1]) };
}

const RAW_IDS = /\b(planting|tree_planting|permeable_paving|rain_garden|seating|sidewalk_width_min|sidewalk_width_max|site_area|candidate_area|protected_area)\b|\((field|map)\b/;
const value = (a: Analysis, key: string) => a.measurements.find((m) => m.key === key)?.value ?? null;

/** Invariants that must hold for every simulated analysis. */
function checkInvariants(c: Case, a: Analysis) {
  const candidate = value(a, 'candidate_area') ?? 0;
  const valid = a.scenarios.filter((s) => s.valid);
  for (const s of valid) {
    expect(s.metrics.candidate_used_m2, `${c.name} ${s.id} used ≤ candidate`).toBeLessThanOrEqual(candidate + 1);
    const ids = s.allocations.filter((x) => (x.area_m2 ?? 0) > 0).map((x) => x.intervention_id);
    expect(new Set(ids).size, `${c.name} ${s.id} no double counting`).toBe(ids.length);
    if (c.mode === 'polygon') {
      expect(candidate + (value(a, 'protected_area') ?? 0)).toBeLessThanOrEqual((value(a, 'site_area') ?? Infinity) + 1);
    } else {
      const wmin = value(a, 'sidewalk_width_min'); const strip = value(a, 'candidate_strip_width');
      if (wmin !== null && strip !== null) expect(a.params.pedestrian_clear_m + a.params.buffer_m + strip).toBeLessThanOrEqual(wmin + 0.02);
    }
    const everyPlantExcluded = a.plant_candidates.length > 0 && a.plant_candidates.every((p) => p.fit === 'excluded');
    const planted = s.allocations.some((x) => (x.intervention_id === 'planting' || x.intervention_id === 'tree_planting') && ((x.area_m2 ?? 0) > 0 || (x.count ?? 0) > 0));
    expect(planted && everyPlantExcluded, `${c.name} ${s.id} no planting when every plant is excluded`).toBe(false);
    const wetPlant = a.plant_candidates.some((p) => p.fit !== 'excluded' && p.water_need === 'high');
    const rain = s.allocations.some((x) => x.intervention_id === 'rain_garden' && (x.area_m2 ?? 0) > 0);
    if (a.plant_candidates.length > 0) expect(rain && !wetPlant, `${c.name} ${s.id} rain garden needs a wet-tolerant plant`).toBe(false);
    if (c.mode === 'polygon') for (const x of s.allocations) expect(x.area_m2 === 0 || (x.area_m2 ?? 0) >= 5, `${c.name} ${s.id} no tiny slice`).toBe(true);
  }
  for (const s of a.scenarios) {
    for (const t of [...s.invalid_reasons, ...s.conditions, ...s.assumptions, ...s.checks.map((k) => k.detail)]) {
      expect(t, `${c.name} Turkish text without raw ids`).not.toMatch(RAW_IDS);
    }
  }
  for (const w of a.warnings) expect(w, `${c.name} warning without raw ids`).not.toMatch(RAW_IDS);
  // Warnings are never stale.
  if (valid.length > 0) expect(a.warnings.some((w) => w.startsWith('Geçerli senaryo yok'))).toBe(false);
  if (valid.length >= 2) expect(a.warnings.some((w) => w.startsWith('Yalnız '))).toBe(false);
  if (a.climate) expect(a.warnings.some((w) => w.startsWith('İklim verisi yok') || w.startsWith('İklim verisi alınamadı'))).toBe(false);
  if (!a.measurements.some((m) => m.conflict_with.length > 0)) expect(a.warnings.some((w) => w.includes('%15'))).toBe(false);
  expect(a.warnings.filter((w) => w.startsWith('İklim verisi')).length, `${c.name} one climate warning at most`).toBeLessThanOrEqual(1);
}

const CASES: Case[] = [
  // Corridor widths: strip = narrowest sidewalk − 1.8 m pedestrian − 0.2 m buffer.
  { name: 'K1 şerit 0,6 m (T7)', mode: 'corridor', geometry: corridor(20, 2.6), expect: { valid: 3 } },
  { name: 'K2 şerit 1,5 m', mode: 'corridor', geometry: corridor(30, 3.5, 3.6), expect: { valid: 3 } },
  { name: 'K3 şerit 3 m', mode: 'corridor', geometry: corridor(40, 5, 5.5), expect: { valid: 3 } },
  { name: 'K4 kaldırım yaya genişliğinden dar', mode: 'corridor', geometry: corridor(20, 1.6, 1.7), expect: { valid: 0 } },
  { name: 'K5 tam eşik 2,0 m', mode: 'corridor', geometry: corridor(20, 2), expect: { valid: 0 } },
  { name: 'K6 ekolojik', mode: 'corridor', goal: 'ecological', geometry: corridor(20, 2.6), expect: { valid: 3 } },
  { name: 'K7 sosyal', mode: 'corridor', goal: 'social', geometry: corridor(30, 3.5, 3.6), expect: { valid: 3 } },
  { name: 'K8 güneş, ılıman', mode: 'corridor', geometry: corridor(40, 5, 5.5), params: { light: 'sun' }, climate: 'mild', expect: { valid: 3 } },
  { name: 'K9 gölge', mode: 'corridor', geometry: corridor(40, 5, 5.5), params: { light: 'shade' }, climate: 'mild', expect: { valid: 3 } },
  { name: 'K10 soğuk', mode: 'corridor', geometry: corridor(40, 5, 5.5), params: { light: 'sun' }, climate: 'cold', expect: { valid: 3 } },
  { name: 'K11 sıcak-kurak sulamasız', mode: 'corridor', geometry: corridor(40, 5, 5.5), params: { light: 'sun', irrigation: 'no' }, climate: 'hotDry', expect: { valid: 3 } },
  { name: 'K13 iklim kısmen boş', mode: 'corridor', geometry: corridor(40, 5, 5.5), climate: 'partialNull', expect: { valid: 3 } },
  { name: 'K14 çakışan engeller', mode: 'corridor', geometry: corridor(30, 3.5, 3.5, [{ start_m: 5, end_m: 8, reason: 'giriş' }, { start_m: 7, end_m: 10, reason: 'direk' }]),
    expect: { valid: 3, check: (a) => expect(value(a, 'effective_length')).toBeCloseTo(24.97, 1) } },
  { name: 'K16 engel tüm çizgi', mode: 'corridor', geometry: corridor(20, 3.5, 3.5, [{ start_m: 0, end_m: 20, reason: 'otopark' }]), expect: { valid: 0 } },
  { name: 'K19 saha ölçüsü %30 fark: saha ölçüsü kullanılır', mode: 'corridor', geometry: corridor(20, 2.6, 3), field: [field('sidewalk_width_min', 3.4)],
    expect: { valid: 3, check: (a) => {
      expect(value(a, 'sidewalk_width_min')).toBe(3.4);
      expect(a.scenarios[0]!.conditions.join(' ')).toMatch(/Ölçüm çelişkisi — En dar kaldırım genişliği/);
    } } },
  { name: 'K20 yalnız saha ölçüsü, enkesit yok', mode: 'corridor', geometry: { site: line(20), sections: [], protected: [], excluded_intervals: [] },
    field: [field('sidewalk_width_min', 2.6)], expect: { valid: 3 } },
  { name: 'K21 hiç genişlik yok', mode: 'corridor', geometry: { site: line(20), sections: [], protected: [], excluded_intervals: [] }, expect: { valid: 0 } },
  { name: 'K22 saha ölçüsü 0', mode: 'corridor', geometry: corridor(20, 2.6), field: [field('sidewalk_width_min', 0)],
    expect: { geometryStatus: 422, message: /Saha ölçüleri sıfırdan büyük/ } },
  { name: 'K24 yanlış birim', mode: 'corridor', geometry: corridor(20, 2.6), field: [field('sidewalk_width_min', 2.6, 'm2')],
    expect: { geometryStatus: 422, message: /birim m olmalı/ } },
  { name: 'K26 5 km koridor uyarılı', mode: 'corridor', geometry: corridor(5000, 4), expect: { valid: 3, check: (a) => expect(a.warnings.join(' ')).toMatch(/pilot ölçeğinin/) } },
  { name: 'K28 yaya genişliği 0', mode: 'corridor', geometry: corridor(20, 2.6), params: { pedestrian_clear_m: 0 },
    expect: { geometryStatus: 422, message: /Tasarım parametrelerini kontrol edin/ } },
  { name: 'K30 iklim senaryodan sonra', mode: 'corridor', geometry: corridor(40, 5, 5.5), params: { light: 'sun' }, climate: 'cold', climateAfter: true, expect: { valid: 3 } },
  { name: 'K31 AI başarısız', mode: 'corridor', ai: 'fail', geometry: corridor(20, 2.6), expect: { valid: 3 } },
  { name: 'K32 AI yanlış sınıf + düzeltme', mode: 'corridor', ai: 'misclass', correct: 'street', geometry: corridor(20, 2.6),
    expect: { valid: 3, check: (a) => expect(a.area_type).toEqual({ value: 'street', source: 'user', confirmed: true }) } },
  { name: 'K33 AI katalog dışı öneri', mode: 'corridor', ai: 'outsideCatalog', geometry: corridor(20, 2.6),
    expect: { valid: 3, check: (a) => expect(a.photo?.status).toBe('failed') } },
  { name: 'K34 çelişki giderilince uyarılar temizlenir', mode: 'corridor', geometry: corridor(20, 2.6), field: [field('sidewalk_width_min', 4)],
    rerun: { geometry: corridor(20, 2.6) }, expect: { valid: 3 } },
  { name: 'K35 60 m enkesit uyarılı', mode: 'corridor', geometry: corridor(20, 60), expect: { valid: 3, check: (a) => expect(a.warnings.join(' ')).toMatch(/Kaldırım genişliği/) } },
  { name: 'Ç1 küçük 30 m²', mode: 'polygon', geometry: lot(rect(0, 0, 6, 5)), expect: { valid: 3 } },
  { name: 'Ç2 orta 520 m²', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20)), expect: { valid: 3 } },
  { name: 'Ç3 büyük 40.000 m²', mode: 'polygon', geometry: lot(rect(0, 0, 200, 200)), expect: { valid: 3 } },
  { name: 'Ç4 pilot sınırı üstü', mode: 'polygon', geometry: lot(rect(0, 0, 250, 250)), expect: { geometryStatus: 422, message: /pilot sınırını/ } },
  { name: 'Ç5 1 m² altı', mode: 'polygon', geometry: lot(rect(0, 0, 0.8, 1)), expect: { geometryStatus: 422, message: /çok küçük/ } },
  { name: 'Ç7 korunan kenara değiyor', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20), [rect(0, 0, 5, 5)]), expect: { valid: 3 } },
  { name: 'Ç8 korunan sahadan taşıyor', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20), [rect(20, 15, 10, 10)]),
    expect: { valid: 3, check: (a) => expect(a.warnings.join(' ')).toMatch(/saha dışında kaldı/) } },
  { name: 'Ç9 çakışan korunanlar (T6)', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20), [rect(1, 1, 10, 5), rect(9, 1, 5, 10)]),
    expect: { valid: 3, check: (a) => expect(value(a, 'protected_area')).toBeCloseTo(90, -1) } },
  { name: 'Ç11 korunan tamamını kaplıyor', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20), [rect(-1, -1, 30, 25)]), expect: { valid: 0 } },
  { name: 'Ç12 kendini kesen saha', mode: 'polygon', geometry: lot({ type: 'Polygon', coordinates: [[P(0, 0), P(10, 10), P(10, 0), P(0, 10), P(0, 0)]] }),
    expect: { geometryStatus: 422, message: /kendini kesiyor/ } },
  { name: 'Ç18 gölge', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20)), params: { light: 'shade' }, climate: 'mild', expect: { valid: 3 } },
  { name: 'Ç20 soğuk', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20)), params: { light: 'sun' }, climate: 'cold', expect: { valid: 3 } },
  { name: 'Ç21 sıcak-kurak sulamasız', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20)), params: { light: 'sun', irrigation: 'no' }, climate: 'hotDry',
    expect: { valid: 3, check: (a) => {
      for (const s of a.scenarios) expect(s.allocations.find((x) => x.intervention_id === 'rain_garden')!.area_m2).toBe(0);
    } } },
  { name: 'Ç23 saha ölçüsü çizimin 10 katı', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20)), field: [field('site_area', 5000)],
    expect: { geometryStatus: 422, message: /2 katından fazla farklı/ } },
  { name: 'Ç22 saha ölçüsü %35 büyük: saha ölçüsü kullanılır', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20)), field: [field('site_area', 700)],
    expect: { valid: 3, check: (a) => expect(value(a, 'site_area')).toBe(700) } },
  { name: 'Ç26 AI yanlış sınıf + düzeltme', mode: 'polygon', ai: 'misclass', correct: 'vacant_lot', geometry: lot(rect(0, 0, 26, 20)), expect: { valid: 3 } },
  { name: 'Ç27 fotoğrafsız', mode: 'polygon', ai: null, geometry: lot(rect(0, 0, 26, 20)), expect: { valid: 3 } },
  { name: 'Ç29 iklim sonradan + gölge', mode: 'polygon', geometry: lot(rect(0, 0, 26, 20)), params: { light: 'shade' }, climate: 'mild', climateAfter: true, expect: { valid: 3 } },
];

describe('scenario simulation matrix', () => {
  for (const c of CASES) {
    it(c.name, async () => {
      const r = await simulate(c);
      if (c.expect.geometryStatus) {
        expect(r.status).toBe(c.expect.geometryStatus);
        if (c.expect.message) expect(r.message).toMatch(c.expect.message);
        return;
      }
      expect(r.status).toBe(200);
      const a = r.analysis!;
      checkInvariants(c, a);
      if (c.expect.valid !== undefined) expect(a.scenarios.filter((s) => s.valid).length).toBe(c.expect.valid);
      c.expect.check?.(a);
    });
  }
});
