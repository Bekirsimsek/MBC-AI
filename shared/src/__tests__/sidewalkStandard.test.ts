import { describe, expect, it } from 'vitest';
import { assessSidewalk, regulationParams, sidewalkRequirement, type Measurement } from '../index.js';

const m = (key: Measurement['key'], value: number | null): Measurement => ({ key, value, unit: 'm', method: 'field', source: 't', uncertainty: null, conflict_with: [] });
const residential = { street_use: 'residential' as const };

describe('sidewalk regulation check', () => {
  it('uses the table row for the use and the road width', () => {
    expect(sidewalkRequirement('residential', 12).total_m).toBe(2.25);
    expect(sidewalkRequirement('central_business', 40)).toMatchObject({ net_walk_m: 3, safety_m: 1.2, total_m: 4.7 });
    expect(regulationParams('mixed_commercial', null)).toEqual({ pedestrian_clear_m: 2, buffer_m: 0.5 });
  });

  it('gives a 3 m residential sidewalk trees, wheelchair access and the legal minimum', () => {
    const a = assessSidewalk([m('sidewalk_width_min', 3)], residential);
    expect(a).toMatchObject({ meets_minimum: 'yes', accessible: 'yes', planting: 'trees', planting_strip_m: 1.25, with_trees_m: 2.75 });
  });

  it('allows only low planting on a 2,5 m sidewalk', () => {
    const a = assessSidewalk([m('sidewalk_width_min', 2.5)], residential);
    expect(a.planting).toBe('low_planting');
    expect(a.notes.join(' ')).toContain('alçak bitki');
  });

  it('says a 1,2 m sidewalk misses the minimum, blocks wheelchairs and gets no plants', () => {
    const a = assessSidewalk([m('sidewalk_width_min', 1.2)], residential);
    expect(a).toMatchObject({ meets_minimum: 'no', accessible: 'no', planting: 'none' });
    expect(a.notes[0]).toContain('1,05 m eksik');
    expect(a.notes[1]).toContain('engelli erişimine uygun değil');
    expect(a.notes[2]).toContain('bitki önerilmez');
  });

  it('explains what two sidewalks take from a narrow road', () => {
    const a = assessSidewalk([m('sidewalk_width_min', 2), m('road_width', 7)], residential);
    expect(a.road_notes[0]).toContain('4,5 m gerekir');
    expect(a.road_notes[0]).toContain('2,5 m kalır');
    expect(a.road_notes[1]).toContain('1,25 m');
  });

  it('treats an exactly minimum 0,5 m safety strip as room for low plants', () => {
    expect(assessSidewalk([m('sidewalk_width_min', 2.25)], residential).planting).toBe('low_planting');
    expect(assessSidewalk([m('sidewalk_width_min', 2.2)], residential).planting).toBe('none');
  });

  it('lets a wheelchair pass on 1,6 m even where the commercial minimum is missed', () => {
    const a = assessSidewalk([m('sidewalk_width_min', 1.6)], { street_use: 'mixed_commercial' });
    expect(a).toMatchObject({ meets_minimum: 'no', accessible: 'yes' });
  });

  it('cannot decide without a sidewalk width', () => {
    expect(assessSidewalk([], residential)).toMatchObject({ meets_minimum: 'unknown', accessible: 'unknown', planting: null });
  });
});

describe('road width measurement', async () => {
  const { computeMeasurements, DesignParamsSchema } = await import('../index.js');
  const line = (a: [number, number], b: [number, number]) => ({ type: 'LineString' as const, coordinates: [a, b] });
  const base = { site: line([29, 41], [29.001, 41]), sections: [line([29, 41], [29, 41.00002])], protected: [], excluded_intervals: [] };
  it('reports the narrowest drawn road section, and nothing when the road was not drawn', () => {
    const params = DesignParamsSchema.parse({});
    const without = computeMeasurements(base, 'corridor', params, []);
    expect(without.ok && without.value.measurements.some((x) => x.key === 'road_width')).toBe(false);
    const withRoad = computeMeasurements({ ...base, road_sections: [line([29, 41], [29, 41.0001]), line([29.0005, 41], [29.0005, 41.00009])] }, 'corridor', params, []);
    const road = withRoad.ok ? withRoad.value.measurements.find((x) => x.key === 'road_width') : undefined;
    expect(road?.value).toBeCloseTo(10.01, 1);
  });
});

describe('street use from the map', async () => {
  const { guessStreetUse } = await import('../index.js');
  it('reads schools, shops, industry and homes from OSM tags', () => {
    expect(guessStreetUse('amenity', 'school', {})).toEqual({ use: 'public_services', evidence: 'Tıkladığınız yerde okul var.' });
    expect(guessStreetUse('shop', 'bakery', {}).use).toBe('mixed_commercial');
    expect(guessStreetUse('amenity', 'cafe', {}).use).toBe('mixed_commercial');
    expect(guessStreetUse('building', 'apartments', { road: 'X' }).use).toBe('residential');
    expect(guessStreetUse('highway', 'residential', {}).use).toBe('residential');
    expect(guessStreetUse('building', 'yes', { industrial: 'OSTİM' }).use).toBe('industrial');
    expect(guessStreetUse('place', 'house', { retail: 'Çarşı' }).use).toBe('mixed_commercial');
  });
  it('returns nothing when the tags do not say, so the user is asked', () => {
    expect(guessStreetUse('highway', 'primary', { road: 'Atatürk Bulvarı' })).toEqual({ use: null, evidence: null });
    expect(guessStreetUse(undefined, undefined, undefined).use).toBeNull();
  });
});
