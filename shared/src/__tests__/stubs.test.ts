import { describe, expect, it } from 'vitest';
import {
  DesignParamsSchema,
  buildScenarios,
  computeMeasurements,
  filterPlants,
  summarizeClimate,
  validateCatalog,
  type SiteGeometry,
} from '../index.js';

const params = DesignParamsSchema.parse({});
const geometry: SiteGeometry = {
  site: { type: 'LineString', coordinates: [[28.98, 41], [28.981, 41]] },
  sections: [],
  protected: [],
  excluded_intervals: [],
};

describe('S2 entry points (C2 and C7 implemented)', () => {
  it('computeMeasurements is implemented (C2) and returns a Result instead of throwing', () => {
    const r = computeMeasurements(geometry, 'corridor', params, []);
    expect(r.ok).toBe(true);
    const bad = computeMeasurements({ ...geometry, site: { type: 'Polygon', coordinates: [] } }, 'polygon', params, []);
    expect(bad.ok).toBe(false);
  });

  it('summarizeClimate on empty data returns nulls, never invented values', () => {
    const s = summarizeClimate(
      { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [], et0_fao_evapotranspiration: [] },
      { start: '2016-01-01', end: '2025-12-31' },
    );
    expect(s.annual_precip_mm).toBeNull();
    expect(s.abs_min_c).toBeNull();
    expect(s.period).toEqual({ start: '2016-01-01', end: '2025-12-31' });
  });

  it('filterPlants on an empty catalog returns an empty list', () => {
    expect(filterPlants([], null, { mode: 'corridor', candidate_strip_width_m: null, irrigation: 'unknown', light: 'unknown' })).toEqual([]);
  });

  it('buildScenarios returns a Result; without measurements no scenario is valid', () => {
    const r = buildScenarios({
      mode: 'polygon', goal: 'balanced', params, measurements: [], excluded_intervals: [],
      climate: null, plant_candidates: [], interventions: [],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.scenarios.every((sc) => !sc.valid)).toBe(true);
  });
});

const plant = {
  id: 'groundcover_drought',
  name_tr: 'Kuraklığa dayanıklı yer örtücü',
  example_species: [],
  type: 'groundcover',
  mature_width_m: null,
  min_strip_width_m: null,
  spacing_m: null,
  min_temp_c: null,
  water_need: null,
  light: ['sun', 'part'],
  maintenance: null,
  native_tr: 'unknown',
  invasive_risk: 'unknown',
  allergen_note: null,
  sources: [],
};
const intervention = {
  id: 'planting',
  name_tr: 'Bitkilendirme',
  category: 'planted',
  min_area_m2: null,
  min_width_m: null,
  counts_as: ['planted', 'permeable'],
  requires: [],
  needs_permission: false,
  sources: [],
};

describe('validateCatalog', () => {
  it('accepts records whose unknown values are null', () => {
    const r = validateCatalog([plant], [intervention]);
    expect(r.ok).toBe(true);
  });

  it('rejects a numeric value without a source URL', () => {
    const r = validateCatalog([{ ...plant, spacing_m: 0.3 }], [intervention]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]!.code).toBe('CATALOG_MISSING_SOURCE');
  });

  it('accepts a numeric value with a source for that field', () => {
    const sourced = { ...plant, spacing_m: 0.3, sources: [{ field: 'spacing_m', url: 'https://example.org/kaynak' }] };
    expect(validateCatalog([sourced], [intervention]).ok).toBe(true);
  });

  it('rejects duplicate ids and malformed input without throwing', () => {
    const dup = validateCatalog([plant, plant], [intervention]);
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.errors[0]!.code).toBe('CATALOG_DUPLICATE_ID');
    const bad = validateCatalog('not an array', null);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.every((e) => e.message_tr.length > 0)).toBe(true);
  });
});
