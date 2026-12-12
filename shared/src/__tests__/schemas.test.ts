import { describe, expect, it } from 'vitest';
import street from '../../fixtures/street.analysis.json';
import lot from '../../fixtures/lot.analysis.json';
import {
  AnalysisSchema,
  ApiErrorSchema,
  CONTRACT_VERSION,
  DesignParamsSchema,
  FieldMeasurementSchema,
  MeasurementSchema,
  PhotoAnalysisSchema,
  type Analysis,
} from '../index.js';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('contract version', () => {
  it('is 1', () => {
    expect(CONTRACT_VERSION).toBe(1);
  });
});

describe('fixtures', () => {
  it.each([
    ['street', street],
    ['lot', lot],
  ])('%s fixture passes AnalysisSchema', (_name, fixture) => {
    const result = AnalysisSchema.safeParse(fixture);
    expect(result.error?.issues).toBeUndefined();
    expect(result.success).toBe(true);
  });

  it('fixtures are labelled as sample data, not live results', () => {
    for (const f of [street, lot]) expect(f.warnings[0]).toContain('Örnek veri');
  });
});

describe('AnalysisSchema', () => {
  const valid = street as unknown as Analysis;

  it('accepts a valid analysis', () => {
    expect(AnalysisSchema.parse(valid).id).toBe('fixture-street');
  });

  it('rejects an unknown mode', () => {
    expect(AnalysisSchema.safeParse({ ...clone(valid), mode: 'circle' }).success).toBe(false);
  });

  it('rejects a missing required field', () => {
    const { goal: _goal, ...rest } = clone(valid);
    expect(AnalysisSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects coordinates out of WGS84 range', () => {
    const bad = clone(valid);
    bad.location.lat = 120;
    expect(AnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects a line with a single point', () => {
    const bad = clone(valid);
    bad.geometry = { ...bad.geometry!, site: { type: 'LineString', coordinates: [[28.98, 41]] } };
    expect(AnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects a negative measurement', () => {
    const bad = clone(valid);
    bad.measurements[0]!.value = -1;
    expect(AnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it('accepts null for unknown measurement and climate values', () => {
    const ok = clone(valid);
    ok.measurements[0]!.value = null;
    ok.climate = null;
    expect(AnalysisSchema.safeParse(ok).success).toBe(true);
  });

  it('rejects an excluded interval whose end is before its start', () => {
    const bad = clone(valid);
    bad.geometry!.excluded_intervals = [{ start_m: 8, end_m: 5, reason: 'giriş' }];
    expect(AnalysisSchema.safeParse(bad).success).toBe(false);
  });
});

describe('DesignParamsSchema', () => {
  it('fills the prototype defaults', () => {
    expect(DesignParamsSchema.parse({})).toEqual({
      pedestrian_clear_m: 1.8,
      buffer_m: 0.2,
      end_clearance_m: 1.0,
      allow_vehicle_conversion: false,
      irrigation: 'unknown',
      light: 'unknown',
      land_use: null,
      tree_kind: null,
      farming: null,
      street_use: 'residential',
    });
  });

  it('accepts a lot land use and rejects unknown ones', () => {
    expect(DesignParamsSchema.parse({ land_use: 'trees', tree_kind: 'fruit' })).toMatchObject({ land_use: 'trees', tree_kind: 'fruit' });
    expect(DesignParamsSchema.safeParse({ land_use: 'sidewalk' }).success).toBe(false);
    expect(DesignParamsSchema.safeParse({ tree_kind: 'palm' }).success).toBe(false);
  });

  it('rejects a zero pedestrian width', () => {
    expect(DesignParamsSchema.safeParse({ pedestrian_clear_m: 0 }).success).toBe(false);
  });
});

describe('measurements', () => {
  it('rejects zero or negative field measurements (T4)', () => {
    for (const value of [0, -0.5]) {
      expect(FieldMeasurementSchema.safeParse({ key: 'sidewalk_width_min', value, unit: 'm', note: null }).success).toBe(false);
    }
  });

  it('rejects an unknown measurement method', () => {
    const m = { key: 'site_area', value: 1, unit: 'm2', method: 'guess', source: 'x', uncertainty: null, conflict_with: [] };
    expect(MeasurementSchema.safeParse(m).success).toBe(false);
  });
});

describe('PhotoAnalysisSchema', () => {
  it('accepts a failed analysis with a Turkish error', () => {
    expect(PhotoAnalysisSchema.safeParse(lot.photo).success).toBe(true);
  });

  it('rejects an ok analysis without AI fields', () => {
    expect(PhotoAnalysisSchema.safeParse({ status: 'ok', model: 'mock' }).success).toBe(false);
  });
});

describe('ApiErrorSchema', () => {
  it('accepts the shared error body', () => {
    expect(ApiErrorSchema.safeParse({ error: { code: 'INVALID_GEOMETRY', message_tr: 'Çokgen kendini kesiyor.' } }).success).toBe(true);
  });

  it('requires a Turkish message', () => {
    expect(ApiErrorSchema.safeParse({ error: { code: 'X' } }).success).toBe(false);
  });
});
