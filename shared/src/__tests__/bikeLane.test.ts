import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import lot from '../../fixtures/lot.analysis.json' with { type: 'json' };
import {
  AnalysisSchema, assessBikeLane, BIKE_BUFFER_M, BIKE_BUFFER_PARKING_M, BIKE_PATH_ONE_WAY_M, compareAlternatives, designDecisions,
  MIN_CARRIAGEWAY_M, streetDesign, streetPlan, type Analysis,
} from '../index.js';

const base = () => AnalysisSchema.parse(JSON.parse(JSON.stringify(fixture))) as Analysis;
const withRoad = (road: number | null, sidewalk: number | null = 2.6): Analysis => {
  const a = base();
  const measurements = a.measurements.map((m) => (m.key === 'sidewalk_width_min' ? { ...m, value: sidewalk } : m));
  if (road !== null) measurements.push({ key: 'road_width', value: road, unit: 'm', method: 'field', source: 'Saha ölçümü', uncertainty: null, conflict_with: [] });
  return { ...a, measurements };
};

describe('bisiklet yolu', () => {
  it('uses the regulation widths (Ek-1: 130 cm path; Ek-3: 60 cm, 100 cm along parking)', () => {
    expect(BIKE_PATH_ONE_WAY_M).toBe(1.3);
    expect(BIKE_BUFFER_M).toBe(0.6);
    expect(BIKE_BUFFER_PARKING_M).toBe(1.0);
    expect(MIN_CARRIAGEWAY_M).toBe(6);
  });

  it('needs room for two tree sidewalks, two paths and a carriageway', () => {
    // Residential sidewalk with a tree strip: 0,25 + 1,5 + 1 = 2,75 m (wider than today's 2,6 m).
    const b = assessBikeLane(withRoad(12));
    expect(b.sidewalk_each_m).toBe(2.75);
    expect(b.needed_road_m).toBe(15.3);
    expect(b.needed_road_parking_m).toBe(16.1);
  });

  it('does not propose a path on a narrow street and says why', () => {
    const b = assessBikeLane(withRoad(12));
    expect(b.status).toBe('too_narrow');
    expect(b.carriageway_after_m).toBeNull();
    expect(b.summary).toContain('Bisiklet yolu önerilmedi');
    expect(b.summary).toContain('15,3 m');
    expect(b.summary).toContain('3,3 m eksik');
  });

  it('proposes a path without parking when only the 60 cm safety distance fits', () => {
    const b = assessBikeLane(withRoad(15.5));
    expect(b.status).toBe('fits_no_parking');
    expect(b.buffer_m).toBe(0.6);
    expect(b.carriageway_after_m).toBe(6.2);
    expect(b.summary).toContain('park kaldırılmalı');
  });

  it('proposes a path with the 1 m safety distance on a wide street', () => {
    const b = assessBikeLane(withRoad(20));
    expect(b.status).toBe('fits');
    expect(b.buffer_m).toBe(1);
    expect(b.carriageway_after_m).toBe(9.9);
    expect(b.summary).toContain('Bisiklet yolu önerilir');
  });

  it('keeps a wider sidewalk as it is', () => {
    expect(assessBikeLane(withRoad(20, 4)).sidewalk_each_m).toBe(4);
  });

  it('cannot decide without the road width', () => {
    const b = assessBikeLane(withRoad(null));
    expect(b.status).toBe('unknown');
    expect(b.summary).toContain('Yol genişliği bilinmediği');
  });

  it('draws the path in the plan between the sidewalk and the carriageway', () => {
    // Sidewalk not measured: the plan shows a regulation sidewalk with a tree strip.
    const plan = streetPlan(withRoad(20, null))!;
    const kinds = plan.bands.map((b) => b.kind);
    expect(kinds.slice(-3)).toEqual(['bike', 'bike_buffer', 'road']);
    expect(plan.bands.at(-1)!.width_m).toBe(9.9);
    expect(plan.bike_note).toContain('Bisiklet yolu önerilir');
    const narrow = streetPlan(withRoad(12, null))!;
    expect(narrow.bands.some((b) => b.kind === 'bike')).toBe(false);
    expect(narrow.bike_note).toContain('önerilmedi');
    expect(streetPlan(withRoad(null, null))!.bike_note).toBeNull();
  });

  it('shows up in the design table, the alternatives and the design decisions', () => {
    const wide = withRoad(20);
    expect(streetDesign(wide)!.rows.find((r) => r.change.includes('bisiklet yolu'))!.basis).toBe('regulation');
    expect(streetDesign(withRoad(12))!.rows.some((r) => r.change.startsWith('Bisiklet yolu önerilmedi'))).toBe(true);
    expect(streetDesign(withRoad(null))!.rows.some((r) => /bisiklet/i.test(r.change))).toBe(false);
    const cmp = compareAlternatives(wide);
    if (cmp) expect(cmp.bike!.display).toBe('İki yana 1,3 m');
    expect(designDecisions(wide)!.find((d) => d.id === 'bike')!.status).toBe('answered');
    expect(designDecisions(withRoad(null))!.find((d) => d.id === 'bike')!.status).toBe('missing');
  });

  it('is not offered for a vacant lot', () => {
    const cmp = compareAlternatives(AnalysisSchema.parse(lot) as Analysis);
    if (cmp) expect(cmp.bike).toBeNull();
  });
});
