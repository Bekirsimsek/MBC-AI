import { describe, expect, it } from 'vitest';
import { ndviClass, ndviConflict, ndviFactLines, summarizeNdvi, ndviUnavailable, NdviSummarySchema } from '../ndvi.js';
import { phClassTr, summarizeSoil, usdaTexture, SoilSummarySchema, soilFactLines } from '../soil.js';

const stats = { min: 0.05, max: 0.45, mean: 0.118, median: 0.0997, count: 1131, valid_pixels: 1131, percentile_2: 0.061, percentile_98: 0.328 };
const scene = { id: 'S2B_MSIL2A_20260912', datetime: '2026-09-12T08:35:59Z', cloud_pct: 0.001 };

describe('NDVI', () => {
  it('classifies by the USGS limits', () => {
    expect(ndviClass(-0.2)).toBe('water');
    expect(ndviClass(0.1)).toBe('bare');
    expect(ndviClass(0.15)).toBe('very_sparse');
    expect(ndviClass(0.3)).toBe('sparse');
    expect(ndviClass(0.55)).toBe('moderate');
    expect(ndviClass(0.7)).toBe('dense');
  });
  it('summarizes a statistics answer with its date', () => {
    const s = NdviSummarySchema.parse(summarizeNdvi(stats, scene));
    expect(s).toMatchObject({ status: 'ok', median: 0.1, mean: 0.12, class: 'bare', scene_date: '2026-09-12', valid_pixels: 1131 });
    expect(s.note_tr).toContain('2026-09-12');
    expect(ndviFactLines(s)[0]).toContain('Çıplak toprak');
  });
  it('is unavailable for missing or impossible values', () => {
    expect(summarizeNdvi({}, scene).status).toBe('unavailable');
    expect(summarizeNdvi({ ...stats, mean: 3, median: 3 }, scene).status).toBe('unavailable');
    expect(summarizeNdvi({ ...stats, valid_pixels: 0, count: 0 }, scene).status).toBe('unavailable');
    expect(ndviFactLines(null)[0]).toContain('yok');
  });
  it('flags a reading that contradicts the measurement', () => {
    const bare = summarizeNdvi(stats, scene);
    const dense = summarizeNdvi({ ...stats, mean: 0.7, median: 0.72 }, scene);
    expect(ndviConflict(['trees', 'grass'], bare)).toContain('yeşil olarak yorumladı');
    expect(ndviConflict(['trees', 'bare_soil'], bare)).toBeNull();
    expect(ndviConflict(['built', 'paved'], dense)).toContain('bitki görmedi');
    expect(ndviConflict(['unclear'], bare)).toBeNull();
    expect(ndviConflict(['trees'], ndviUnavailable())).toBeNull();
  });
});

const layer = (name: string, d: number, values: (number | null)[]) => ({
  name, unit_measure: { d_factor: d }, depths: ['0-5cm', '5-15cm', '15-30cm'].map((label, i) => ({ label, values: { mean: values[i] } })),
});
// Values from a live SoilGrids answer near Ankara (lon 32.60, lat 39.80).
const answer = { properties: { layers: [
  layer('clay', 10, [329, 330, 364]), layer('phh2o', 10, [74, 76, 76]), layer('sand', 10, [282, 282, 263]),
  layer('silt', 10, [388, 388, 373]), layer('soc', 10, [363, 183, 125]),
] } };

describe('soil', () => {
  it('uses the USDA texture triangle', () => {
    expect(usdaTexture(92, 4, 4)).toBe('sand');
    expect(usdaTexture(82, 12, 6)).toBe('loamy_sand');
    expect(usdaTexture(65, 25, 10)).toBe('sandy_loam');
    expect(usdaTexture(40, 40, 20)).toBe('loam');
    expect(usdaTexture(20, 65, 15)).toBe('silt_loam');
    expect(usdaTexture(5, 88, 7)).toBe('silt');
    expect(usdaTexture(60, 12, 28)).toBe('sandy_clay_loam');
    expect(usdaTexture(32, 34, 34)).toBe('clay_loam');
    expect(usdaTexture(10, 55, 35)).toBe('silty_clay_loam');
    expect(usdaTexture(50, 5, 45)).toBe('sandy_clay');
    expect(usdaTexture(5, 50, 45)).toBe('silty_clay');
    expect(usdaTexture(20, 20, 60)).toBe('clay');
  });
  it('names pH classes', () => {
    expect(phClassTr(5.0)).toBe('Çok kuvvetli asidik');
    expect(phClassTr(7.0)).toBe('Nötr');
    expect(phClassTr(7.6)).toBe('Hafif bazik (alkali)');
  });
  it('turns a SoilGrids answer into a 0–30 cm summary', () => {
    const s = SoilSummarySchema.parse(summarizeSoil(answer));
    expect(s).toMatchObject({ status: 'ok', texture: 'clay_loam', texture_tr: 'Killi tın', ph: 7.6, ph_class_tr: 'Hafif bazik (alkali)' });
    expect(s.clay_pct! + s.sand_pct! + s.silt_pct!).toBeCloseTo(100, 0);
    expect(s.organic_carbon_g_per_kg).toBeCloseTo(18.4, 1);
    expect(soilFactLines(s)[0]).toContain('Killi tın');
  });
  it('says there is no data for masked (urban) points and is unavailable for broken answers', () => {
    const masked = { properties: { layers: [layer('clay', 10, [null, null, null]), layer('sand', 10, [null, null, null]), layer('silt', 10, [null, null, null])] } };
    expect(summarizeSoil(masked)).toMatchObject({ status: 'no_data', texture: null, clay_pct: null });
    expect(summarizeSoil({}).status).toBe('unavailable');
    expect(summarizeSoil(null).status).toBe('unavailable');
  });
});

import { NDVI_MEANING_TR, monthYearTr } from '../ndvi.js';
import { soilMeaningTr, soilUnavailable } from '../soil.js';
describe('plain meanings', () => {
  it('has a digit-free sentence for every NDVI class and reads the month', () => {
    expect(Object.values(NDVI_MEANING_TR).every((t) => !/\d/.test(t))).toBe(true);
    expect(monthYearTr('2026-04-26')).toBe('Nisan 2026');
    expect(monthYearTr(null)).toBeNull();
  });
  it('explains the soil texture and only notable pH', () => {
    const s = summarizeSoil(answer);
    expect(soilMeaningTr(s)).toContain('Killi tınlı');
    expect(soilMeaningTr(s)).not.toContain('kireçli');
    expect(soilMeaningTr({ ...s, texture: 'sand', ph: 5 })).toContain('asidik');
    expect(soilMeaningTr(soilUnavailable())).toBeNull();
  });
});
