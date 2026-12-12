import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalysisSchema } from '@urban2053/shared';
import { createApp } from '../app.js';
import { mockOutput, validatedAnalyzer } from '../services/ai/index.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64');
const P = (x: number, y: number): [number, number] => [29 + x / (111320 * Math.cos((41 * Math.PI) / 180)), 41 + y / 111320];
let widths = { sidewalk_m: 2.04 as number | null, road_m: 500 as number | null, basis: 'Kapı ve park etmiş araca göre.' };

describe('photo width estimates', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let base: string;
  beforeAll(async () => {
    server = createApp({ env: {}, dependencies: { climate: async () => null,
      photo: validatedAnalyzer('gemini', 'g', async () => ({ ...mockOutput, width_estimates: widths,
        obstacles: [...mockOutput.obstacles, { type: 'araç', description: 'Kaldırıma park etmiş araç', blocks_pedestrians: 'yes' as const }] })) } }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/analyses';
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))));

  async function streetWithPhoto(field: unknown[] = [], photo_widths?: unknown) {
    const a = AnalysisSchema.parse(await (await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ location: { lat: 41, lon: 29, label: null }, mode: 'corridor', goal: 'balanced' }) })).json());
    const geometry = { site: { type: 'LineString', coordinates: [P(0, 0), P(30, 0)] }, sections: [], protected: [], excluded_intervals: [], ...(photo_widths ? { photo_widths } : {}) };
    expect((await fetch(base + '/' + a.id + '/geometry', { method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geometry, params: {}, field_measurements: field }) })).status).toBe(200);
    const form = new FormData();
    form.append('photo', new Blob([Uint8Array.from(png)], { type: 'image/png' }), 'p.png');
    expect((await fetch(base + '/' + a.id + '/photo', { method: 'POST', body: form })).status).toBe(200);
    return AnalysisSchema.parse(await (await fetch(base + '/' + a.id)).json());
  }

  it('fills the sidewalk width from the photo, labelled, and drops an implausible road width', async () => {
    const saved = await streetWithPhoto();
    expect(saved.photo).toMatchObject({ status: 'ok', width_estimates: { sidewalk_m: 2, road_m: null } });
    expect(saved.measurements.find((m) => m.key === 'sidewalk_width_min')).toMatchObject({ value: 2, method: 'ai_observation', source: 'Fotoğraftan yapay zekâ tahmini' });
    expect(saved.measurements.find((m) => m.key === 'road_width')).toBeUndefined();
  });

  it('lets a typed width win, and ignores photo widths sent by the client', async () => {
    widths = { sidewalk_m: null, road_m: null, basis: 'Görünmüyor.' };
    const typed = await streetWithPhoto([{ key: 'sidewalk_width_min', value: 1.5, unit: 'm', note: null }], { sidewalk_m: 9, road_m: 30 });
    expect(typed.measurements.find((m) => m.key === 'sidewalk_width_min')).toMatchObject({ value: 1.5, method: 'field' });
    expect(typed.measurements.find((m) => m.key === 'road_width')).toBeUndefined();
  });

  it('feeds the live photo observations into the scenario engine', async () => {
    widths = { sidewalk_m: null, road_m: null, basis: 'Görünmüyor.' };
    const saved = await streetWithPhoto([{ key: 'sidewalk_width_min', value: 3.5, unit: 'm', note: null }]);
    const res = await fetch(base + '/' + saved.id + '/scenarios', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ goal: 'balanced', params: {} }) });
    expect(res.status).toBe(200);
    const { scenarios } = (await res.json()) as { scenarios: { conditions: string[]; evidence_links?: { observation: string }[] }[] };
    expect(scenarios[0]!.conditions.some((c) => c.includes('Kaldırıma park etmiş araç'))).toBe(true);
    expect(scenarios[0]!.evidence_links?.some((l) => l.observation === 'Yaya engeli: Kaldırıma park etmiş araç')).toBe(true);
  });
});
