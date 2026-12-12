import { describe, expect, it } from 'vitest';
import {
  MAX_POLYGON_AREA_M2,
  candidateAreaPolygon,
  corridorCandidate,
  effectiveLength,
  freeSegments,
  lineLengthM,
  mergeIntervals,
  plantingCount,
  polygonAreaM2,
  protectedAreaWithinSite,
  validatePolygon,
} from '../geometry.js';
import type { Polygon } from '../schemas.js';
import { ORIGIN, line, offset, rect, within } from './helpers.js';

describe('T1 · polygon area', () => {
  it('20 × 8 m rectangle built from metre offsets near Istanbul is 160 m² ± 0.5 %', () => {
    const r = rect(0, 0, 20, 8);
    expect(validatePolygon(r).ok).toBe(true);
    const area = polygonAreaM2(r);
    expect(within(area, 160, 0.005)).toBe(true);
  });
});

describe('T2 · line length', () => {
  it('100 m east-west line is 100 m ± 0.5 %', () => {
    expect(within(lineLengthM(line([0, 0], [100, 0])), 100, 0.005)).toBe(true);
  });

  it('degenerate line gives 0 instead of throwing', () => {
    expect(lineLengthM({ type: 'LineString', coordinates: [ORIGIN] })).toBe(0);
  });
});

describe('T3 · invalid polygons', () => {
  it('self-intersecting bow-tie is rejected with a Turkish message', () => {
    const bowTie: Polygon = {
      type: 'Polygon',
      coordinates: [[offset(0, 0), offset(10, 10), offset(10, 0), offset(0, 10), offset(0, 0)]],
    };
    const r = validatePolygon(bowTie);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]!.code).toBe('POLYGON_SELF_INTERSECTS');
      expect(r.errors[0]!.message_tr).toMatch(/kendini kesiyor/);
    }
  });

  it('polygon with only 2 distinct corners is rejected', () => {
    const a = offset(0, 0);
    const b = offset(10, 0);
    for (const ring of [[a, b, a], [a, b, b, a]]) {
      const r = validatePolygon({ type: 'Polygon', coordinates: [ring] });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.errors[0]!.code).toBe('POLYGON_TOO_FEW_VERTICES');
        expect(r.errors[0]!.message_tr).toMatch(/en az 3 farklı köşe/);
      }
    }
  });

  it('open ring, tiny and oversized polygons are rejected, not thrown', () => {
    const open: Polygon = { type: 'Polygon', coordinates: [[offset(0, 0), offset(5, 0), offset(5, 5), offset(0, 5)]] };
    expect(validatePolygon(open)).toMatchObject({ ok: false, errors: [{ code: 'POLYGON_NOT_CLOSED' }] });
    expect(validatePolygon(rect(0, 0, 0.5, 0.5))).toMatchObject({ ok: false, errors: [{ code: 'POLYGON_TOO_SMALL' }] });
    expect(MAX_POLYGON_AREA_M2).toBe(50_000);
    expect(validatePolygon(rect(0, 0, 300, 200))).toMatchObject({ ok: false, errors: [{ code: 'POLYGON_TOO_LARGE' }] });
    expect(validatePolygon({ type: 'Polygon', coordinates: [] })).toMatchObject({ ok: false, errors: [{ code: 'POLYGON_EMPTY' }] });
  });
});

describe('T5 · protected area overflowing the site', () => {
  it('is clipped to the site and produces a warning', () => {
    const site = rect(0, 0, 20, 10); // 200 m²
    const prot = rect(15, 0, 25, 10); // 100 m², half outside
    const r = protectedAreaWithinSite(site, [prot]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(within(r.value.area_m2, 50, 0.01)).toBe(true);
      expect(within(r.value.outside_m2, 50, 0.01)).toBe(true);
      expect(r.warnings[0]).toMatch(/saha dışında/);
    }
  });

  it('protected area fully outside the site counts as 0 with a warning', () => {
    const r = protectedAreaWithinSite(rect(0, 0, 20, 10), [rect(30, 0, 40, 10)]);
    expect(r).toMatchObject({ ok: true, value: { area_m2: 0, geometry: null } });
    if (r.ok) expect(r.warnings[0]).toMatch(/tamamen dışında/);
  });

  it('an invalid protected polygon is reported with its number', () => {
    const bowTie: Polygon = {
      type: 'Polygon',
      coordinates: [[offset(1, 1), offset(5, 5), offset(5, 1), offset(1, 5), offset(1, 1)]],
    };
    const r = protectedAreaWithinSite(rect(0, 0, 20, 10), [rect(1, 1, 3, 3), bowTie]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]!.message_tr).toMatch(/^2\. korunan alan/);
  });
});

describe('T6 · overlapping protected areas', () => {
  it('two 50 m² areas sharing 10 m² count as 90 m², not 100', () => {
    const site = rect(0, 0, 30, 20);
    const a = rect(2, 2, 12, 7); // 10 × 5 = 50
    const b = rect(10, 2, 20, 7); // overlaps a by 2 × 5 = 10
    const r = candidateAreaPolygon(site, [a, b]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(within(r.value.protected_area_m2, 90, 0.005)).toBe(true);
      expect(within(r.value.site_area_m2, 600, 0.005)).toBe(true);
      expect(within(r.value.area_m2, 510, 0.005)).toBe(true);
      expect(r.value.geometry).not.toBeNull();
      expect(within(polygonAreaM2(r.value.geometry!), 510, 0.005)).toBe(true);
      expect(r.warnings).toEqual([]);
    }
  });

  it('protection covering the whole site leaves no candidate area', () => {
    const r = candidateAreaPolygon(rect(0, 0, 10, 10), [rect(-1, -1, 11, 11)]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.area_m2).toBeLessThan(0.01);
      expect(r.value.geometry).toBeNull();
      expect(r.warnings.join(' ')).toMatch(/aday alan yok/);
    }
  });

  it('no protected areas: candidate equals the site', () => {
    const r = candidateAreaPolygon(rect(0, 0, 20, 8), []);
    expect(r.ok && within(r.value.area_m2, 160, 0.005)).toBe(true);
  });
});

describe('T7 / T8 · corridor candidate width', () => {
  const params = { pedestrian_clear_m: 1.8, buffer_m: 0.2 };

  it('T7: w 2.6, pedestrian 1.8, buffer 0.2 gives 0.6 m', () => {
    const c = corridorCandidate(2.6, 2.6, params);
    expect(c.width_m).toBeCloseTo(0.6, 9);
    expect(c.width_m * 20).toBeCloseTo(12, 9);
  });

  it('T8: w 1.9 gives 0, never negative', () => {
    expect(corridorCandidate(1.9, 1.9, params)).toEqual({ width_m: 0, upper_width_m: 0 });
  });

  it('uses the narrowest width and reports the widest as an upper bound only', () => {
    const c = corridorCandidate(2.4, 3.0, params);
    expect(c.width_m).toBeCloseTo(0.4, 9);
    expect(c.upper_width_m).toBeCloseTo(1.0, 9);
  });
});

describe('T9 · obstacle intervals', () => {
  it('L 30 with [5–8] and [7–10] merges to one 5 m obstacle: L_e = 25 m', () => {
    const intervals = [
      { start_m: 5, end_m: 8, reason: 'bina girişi' },
      { start_m: 7, end_m: 10, reason: 'direk' },
    ];
    expect(mergeIntervals(intervals)).toEqual([{ start_m: 5, end_m: 10 }]);
    expect(effectiveLength(30, intervals)).toBe(25);
  });

  it('merges unsorted and touching intervals, drops empty ones', () => {
    expect(
      mergeIntervals([
        { start_m: 20, end_m: 22 },
        { start_m: 0, end_m: 2 },
        { start_m: 2, end_m: 4 },
        { start_m: 9, end_m: 9 },
      ]),
    ).toEqual([
      { start_m: 0, end_m: 4 },
      { start_m: 20, end_m: 22 },
    ]);
  });

  it('clips obstacles to the line and never returns a negative length', () => {
    expect(effectiveLength(30, [{ start_m: 25, end_m: 40 }])).toBe(25);
    expect(effectiveLength(10, [{ start_m: 0, end_m: 50 }])).toBe(0);
  });

  it('free segments are the stretches between obstacles', () => {
    expect(freeSegments(30, [{ start_m: 5, end_m: 8 }, { start_m: 7, end_m: 10 }])).toEqual([5, 20]);
    expect(freeSegments(30, [])).toEqual([30]);
  });
});

describe('T10 · planting count', () => {
  it('ℓ 10 m, c 1, s 2 gives n = 5', () => {
    expect(plantingCount(10, 1, 2)).toBe(5);
  });

  it('unknown spacing gives null, not an invented count', () => {
    expect(plantingCount(10, 1, null)).toBeNull();
  });

  it('counts per free stretch and skips stretches shorter than both end clearances', () => {
    // 5 m: floor(3/2)+1 = 2; 20 m: floor(18/2)+1 = 10; 1.5 m: too short
    expect(plantingCount([5, 20, 1.5], 1, 2)).toBe(12);
    expect(plantingCount([], 1, 2)).toBe(0);
  });
});
