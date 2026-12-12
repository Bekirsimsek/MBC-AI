import { describe, expect, it } from 'vitest';
import lotFixture from '../../fixtures/lot.analysis.json' with { type: 'json' };
import streetFixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import {
  AnalysisSchema,
  DesignParamsSchema,
  MeasurementSchema,
  computeMeasurements,
  isConflict,
  resolveMeasurement,
  type FieldMeasurement,
  type Measurement,
  type MeasurementKey,
  type SiteGeometry,
} from '../index.js';
import { line, offset, rect, within } from './helpers.js';

const params = DesignParamsSchema.parse({});

const byKey = (ms: Measurement[], key: MeasurementKey): Measurement => {
  const m = ms.find((x) => x.key === key);
  if (!m) throw new Error(`missing ${key}`);
  return m;
};

const corridor = (widths: number[], intervals: SiteGeometry['excluded_intervals'] = [], length = 20): SiteGeometry => ({
  site: line([0, 0], [length, 0]),
  sections: widths.map((w, i) => line([5 + i * 5, 0], [5 + i * 5, w])),
  protected: [],
  excluded_intervals: intervals,
});

describe('measurement priority and conflicts', () => {
  it('field beats map, which beats photo and AI', () => {
    const m = resolveMeasurement('sidewalk_width_min', [
      { method: 'ai_observation', value: 2.6, source: 'ai', uncertainty: null },
      { method: 'map', value: 2.6, source: 'map', uncertainty: null },
      { method: 'field', value: 2.5, source: 'field', uncertainty: null },
      { method: 'photo_calibrated', value: 2.6, source: 'photo', uncertainty: null },
    ]);
    expect(m).toMatchObject({ method: 'field', value: 2.5, unit: 'm', conflict_with: [] });
  });

  it('a difference above 15 % fills conflict_with and keeps the higher-priority value (no averaging)', () => {
    const m = resolveMeasurement('sidewalk_width_min', [
      { method: 'map', value: 3.2, source: 'map', uncertainty: null },
      { method: 'field', value: 2.6, source: 'field', uncertainty: null },
      { method: 'photo_calibrated', value: 2.8, source: 'photo', uncertainty: null },
    ])!;
    expect(m.value).toBe(2.6);
    expect(m.method).toBe('field');
    expect(m.conflict_with).toEqual(['map']); // 3.2 is +23 %, 2.8 is +7.7 %
  });

  it('exactly 15 % is not a conflict; 0 vs non-zero is', () => {
    expect(isConflict(100, 115)).toBe(false);
    expect(isConflict(100, 115.1)).toBe(true);
    expect(isConflict(0, 0)).toBe(false);
    expect(isConflict(0, 1)).toBe(true);
  });

  it('unknown values never win and never conflict', () => {
    const m = resolveMeasurement('site_area', [
      { method: 'field', value: null, source: 'field', uncertainty: null },
      { method: 'map', value: 160, source: 'map', uncertainty: null },
    ]);
    expect(m).toMatchObject({ method: 'map', value: 160, unit: 'm2', conflict_with: [] });
    expect(resolveMeasurement('site_area', [])).toBeNull();
  });
});

describe('computeMeasurements · polygon mode', () => {
  it('site, protected and candidate area with overlaps counted once (T6 through the S2 entry point)', () => {
    const geometry: SiteGeometry = {
      site: rect(0, 0, 30, 20),
      sections: [],
      protected: [rect(2, 2, 12, 7), rect(10, 2, 20, 7)],
      excluded_intervals: [],
    };
    const r = computeMeasurements(geometry, 'polygon', params, []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ms = r.value.measurements;
    expect(ms.map((m) => m.key)).toEqual(['site_area', 'protected_area', 'candidate_area']);
    for (const m of ms) expect(MeasurementSchema.safeParse(m).success).toBe(true);
    expect(within(byKey(ms, 'site_area').value!, 600, 0.005)).toBe(true);
    expect(within(byKey(ms, 'protected_area').value!, 90, 0.005)).toBe(true);
    expect(within(byKey(ms, 'candidate_area').value!, 510, 0.005)).toBe(true);
    expect(byKey(ms, 'candidate_area').method).toBe('map');
  });

  it('T3 through the entry point: a bow-tie site returns errors, never throws', () => {
    const geometry: SiteGeometry = {
      site: { type: 'Polygon', coordinates: [[offset(0, 0), offset(10, 10), offset(10, 0), offset(0, 10), offset(0, 0)]] },
      sections: [],
      protected: [],
      excluded_intervals: [],
    };
    const r = computeMeasurements(geometry, 'polygon', params, []);
    expect(r).toMatchObject({ ok: false, errors: [{ code: 'POLYGON_SELF_INTERSECTS' }] });
  });

  it('T5 through the entry point: overflow is clipped and warned about', () => {
    const geometry: SiteGeometry = { site: rect(0, 0, 20, 10), sections: [], protected: [rect(15, 0, 25, 10)], excluded_intervals: [] };
    const r = computeMeasurements(geometry, 'polygon', params, []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(within(byKey(r.value.measurements, 'candidate_area').value!, 150, 0.01)).toBe(true);
    expect(r.warnings.join(' ')).toMatch(/saha dışında/);
  });

  it('a field site area wins over the drawing and the conflict is flagged', () => {
    const geometry: SiteGeometry = { site: rect(0, 0, 20, 8), sections: [], protected: [], excluded_intervals: [] };
    const field: FieldMeasurement[] = [{ key: 'site_area', value: 200, unit: 'm2', note: null }];
    const r = computeMeasurements(geometry, 'polygon', params, field);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const site = byKey(r.value.measurements, 'site_area');
    expect(site).toMatchObject({ value: 200, method: 'field', conflict_with: ['map'] });
    expect(byKey(r.value.measurements, 'candidate_area')).toMatchObject({ value: 200, method: 'map' });
    expect(r.warnings.join(' ')).toMatch(/ortalama alınmadı/);
  });

  it('a corridor line in polygon mode is a mode mismatch', () => {
    const r = computeMeasurements(corridor([2.6]), 'polygon', params, []);
    expect(r).toMatchObject({ ok: false, errors: [{ code: 'GEOMETRY_MODE_MISMATCH' }] });
  });
});

describe('computeMeasurements · corridor mode', () => {
  it('T7: L 20, w 2.6, pedestrian 1.8, buffer 0.2 → strip 0.6 m, candidate 12 m²', () => {
    const r = computeMeasurements(corridor([2.6, 2.6]), 'corridor', params, []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ms = r.value.measurements;
    for (const m of ms) expect(MeasurementSchema.safeParse(m).success).toBe(true);
    expect(byKey(ms, 'corridor_length').value).toBeCloseTo(20, 1);
    expect(byKey(ms, 'effective_length').value).toBeCloseTo(20, 1);
    expect(byKey(ms, 'sidewalk_width_min').value).toBeCloseTo(2.6, 2);
    expect(byKey(ms, 'candidate_strip_width').value).toBeCloseTo(0.6, 2);
    expect(within(byKey(ms, 'candidate_area').value!, 12, 0.005)).toBe(true);
    expect(byKey(ms, 'candidate_strip_width').uncertainty).toMatch(/Üst sınır/);
  });

  it('T7 with field width: field 2.6 wins over a 3.2 m drawing, conflict flagged', () => {
    const field: FieldMeasurement[] = [
      { key: 'sidewalk_width_min', value: 2.6, unit: 'm', note: 'şerit metre' },
      { key: 'sidewalk_width_max', value: 2.6, unit: 'm', note: 'şerit metre' },
    ];
    const r = computeMeasurements(corridor([3.2, 3.2]), 'corridor', params, field);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ms = r.value.measurements;
    expect(byKey(ms, 'sidewalk_width_min')).toMatchObject({ value: 2.6, method: 'field', conflict_with: ['map'] });
    expect(byKey(ms, 'candidate_strip_width')).toMatchObject({ value: 0.6, method: 'field' });
    expect(within(byKey(ms, 'candidate_area').value!, 12, 0.005)).toBe(true);
  });

  it('T8: w 1.9 → strip 0 and a "no area" message', () => {
    const r = computeMeasurements(corridor([1.9, 1.9]), 'corridor', params, []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(byKey(r.value.measurements, 'candidate_strip_width').value).toBe(0);
    expect(byKey(r.value.measurements, 'candidate_area').value).toBe(0);
    expect(r.warnings.join(' ')).toMatch(/bitkilendirme alanı yok/);
  });

  it('T9 through the entry point: L 30 with [5–8], [7–10] → L_e 25 m', () => {
    const r = computeMeasurements(
      corridor([2.6], [{ start_m: 5, end_m: 8, reason: 'giriş' }, { start_m: 7, end_m: 10, reason: 'direk' }], 30),
      'corridor',
      params,
      [],
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(byKey(r.value.measurements, 'effective_length').value).toBeCloseTo(25, 1);
    expect(within(byKey(r.value.measurements, 'candidate_area').value!, 15, 0.005)).toBe(true);
  });

  it('variable width uses the narrowest section; widest is the upper bound', () => {
    const r = computeMeasurements(corridor([2.4, 3.0]), 'corridor', params, []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(byKey(r.value.measurements, 'sidewalk_width_max').value).toBeCloseTo(3.0, 2);
    expect(byKey(r.value.measurements, 'candidate_strip_width').value).toBeCloseTo(0.4, 2);
    expect(byKey(r.value.measurements, 'candidate_strip_width').uncertainty).toMatch(/1 m/);
  });

  it('unknown width stays null (never 0) with a warning', () => {
    const r = computeMeasurements(corridor([]), 'corridor', params, []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(byKey(r.value.measurements, 'sidewalk_width_min').value).toBeNull();
    expect(byKey(r.value.measurements, 'candidate_strip_width').value).toBeNull();
    expect(byKey(r.value.measurements, 'candidate_area').value).toBeNull();
    expect(r.warnings.join(' ')).toMatch(/genişliği bilinmiyor/);
  });

  it('T4: zero or negative field values are rejected', () => {
    for (const value of [0, -0.5]) {
      const r = computeMeasurements(corridor([2.6]), 'corridor', params, [
        { key: 'sidewalk_width_min', value, unit: 'm', note: null },
      ]);
      expect(r).toMatchObject({ ok: false, errors: [{ code: 'FIELD_VALUE_INVALID' }] });
    }
  });

  it('wrong unit is rejected; keys of the other mode are ignored with a warning', () => {
    expect(
      computeMeasurements(corridor([2.6]), 'corridor', params, [{ key: 'sidewalk_width_min', value: 2.6, unit: 'm2', note: null }]),
    ).toMatchObject({ ok: false, errors: [{ code: 'FIELD_UNIT_MISMATCH' }] });
    const r = computeMeasurements(corridor([2.6]), 'corridor', params, [{ key: 'site_area', value: 100, unit: 'm2', note: null }]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.warnings.join(' ')).toMatch(/yok sayıldı/);
  });

  it('zero-length line and polygon in corridor mode are errors, not throws', () => {
    const zero: SiteGeometry = { ...corridor([2.6]), site: line([0, 0], [0, 0]) };
    expect(computeMeasurements(zero, 'corridor', params, [])).toMatchObject({ ok: false, errors: [{ code: 'LINE_TOO_SHORT' }] });
    const poly: SiteGeometry = { ...corridor([2.6]), site: rect(0, 0, 10, 10) };
    expect(computeMeasurements(poly, 'corridor', params, [])).toMatchObject({ ok: false, errors: [{ code: 'GEOMETRY_MODE_MISMATCH' }] });
  });

  it('is deterministic: same input, same output', () => {
    const g = corridor([2.6, 2.9], [{ start_m: 3, end_m: 4, reason: 'direk' }]);
    expect(computeMeasurements(g, 'corridor', params, [])).toEqual(computeMeasurements(g, 'corridor', params, []));
  });
});

describe('fixtures agree with the engine', () => {
  it('lot fixture: 600 / 80 / 520 m²', () => {
    const lot = AnalysisSchema.parse(lotFixture);
    const r = computeMeasurements(lot.geometry!, 'polygon', lot.params, []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const m of lot.measurements) {
      expect(within(byKey(r.value.measurements, m.key).value!, m.value!, 0.005)).toBe(true);
    }
  });

  it('street fixture: field width 2.6 m gives a 0.6 m strip and 12 m²', () => {
    const street = AnalysisSchema.parse(streetFixture);
    const field: FieldMeasurement[] = [
      { key: 'sidewalk_width_min', value: 2.6, unit: 'm', note: null },
      { key: 'sidewalk_width_max', value: 2.6, unit: 'm', note: null },
    ];
    const r = computeMeasurements(street.geometry!, 'corridor', street.params, field);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const m of street.measurements) {
      expect(within(byKey(r.value.measurements, m.key).value!, m.value!, 0.005)).toBe(true);
    }
  });
});

describe('plausibility warnings (prototype thresholds, never blocking)', () => {
  const p = DesignParamsSchema.parse({});
  it('warns about an implausibly wide sidewalk and a corridor beyond pilot scale', () => {
    const geometry = { site: line([0, 0], [2500, 0]), sections: [line([10, 0], [10, 60]), line([20, 0], [20, 60])], protected: [], excluded_intervals: [] };
    const r = computeMeasurements(geometry, 'corridor', p, []);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.warnings.join(' ')).toMatch(/Kaldırım genişliği 60 m görünüyor/);
      expect(r.warnings.join(' ')).toMatch(/pilot ölçeğinin \(2000 m\) üstünde/);
    }
  });
  it('conflict warnings use Turkish labels, not raw keys', () => {
    const geometry = { site: line([0, 0], [20, 0]), sections: [line([5, 0], [5, 2.6]), line([15, 0], [15, 2.6])], protected: [], excluded_intervals: [] };
    const r = computeMeasurements(geometry, 'corridor', p, [{ key: 'sidewalk_width_min', value: 3.4, unit: 'm', note: null }]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const text = r.warnings.join(' ');
      expect(text).toMatch(/En dar kaldırım genişliği: saha ölçüsü ile harita çizimi %15'ten fazla farklı; öncelik kuralına göre saha ölçüsü kullanıldı/);
      expect(text).not.toMatch(/sidewalk_width_min|\(field|\bmap\b/);
    }
  });
});
