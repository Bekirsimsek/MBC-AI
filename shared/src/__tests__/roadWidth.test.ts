import { describe, expect, it } from 'vitest';
import { computeMeasurements, DESIGN_PARAM_DEFAULTS, ESTIMATE_SOURCE, SIDEWALK_DERIVED_SOURCE, estimateRoadWidth, parseOsmWidth, streetFactsFromMap, type Position } from '../index.js';

const LAT = 41, LON = 29, M_LAT = 1 / 111320, M_LON = 1 / (111320 * Math.cos((LAT * Math.PI) / 180));
const P = (x: number, y: number): Position => [LON + x * M_LON, LAT + y * M_LAT];
const box = (x: number, y: number, w: number, h: number): Position[] => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)];
const street = { type: 'LineString' as const, coordinates: [P(0, 0), P(60, 0)] };
// Buildings 6 m north and 5 m south of the line: 11 m building to building.
const row = (y: number, h: number) => [0, 15, 30, 45].map((x) => box(x, y, 14, h));

describe('road width from building footprints', () => {
  it('measures building front to building front across the street', () => {
    const e = estimateRoadWidth(street, [...row(6, 10), ...row(-15, 10)])!;
    expect(e.width_m).toBeCloseTo(11, 1);
    expect(e.samples_used).toBeGreaterThanOrEqual(4);
    expect(e.certainty).toBe('high');
    const [a, b] = e.section.coordinates;
    expect(Math.abs(a![1] - b![1]) / M_LAT).toBeCloseTo(11, 1);
  });

  it('takes the median, so one wide gap does not change the answer', () => {
    const north = [box(0, 6, 14, 10), box(15, 6, 14, 10), box(30, 20, 14, 10), box(45, 6, 14, 10)];
    expect(estimateRoadWidth(street, [...north, ...row(-15, 10)])!.width_m).toBeCloseTo(11, 1);
  });

  it('returns null without buildings on both sides, and ignores buildings beyond the search distance', () => {
    expect(estimateRoadWidth(street, row(6, 10))).toBeNull();
    expect(estimateRoadWidth(street, [...row(6, 10), ...row(-60, 10)])).toBeNull();
    expect(estimateRoadWidth(street, [])).toBeNull();
  });

  it('feeds the measurements as a map estimate; a drawn or typed width wins', () => {
    const e = estimateRoadWidth(street, [...row(6, 10), ...row(-15, 10)])!;
    const geometry = { site: street, sections: [], protected: [], excluded_intervals: [], estimated_road_section: e.section };
    const params = { ...DESIGN_PARAM_DEFAULTS, street_use: 'residential' as const };
    const fromMap = computeMeasurements(geometry, 'corridor', params, []);
    if (!fromMap.ok) throw new Error('measure');
    const road = fromMap.value.measurements.find((m) => m.key === 'road_width')!;
    expect(road).toMatchObject({ method: 'map', source: ESTIMATE_SOURCE });
    expect(road.value).toBeCloseTo(11, 1);
    const typed = computeMeasurements(geometry, 'corridor', params, [{ key: 'road_width', value: 9, unit: 'm', note: null }]);
    if (!typed.ok) throw new Error('measure');
    expect(typed.value.measurements.find((m) => m.key === 'road_width')).toMatchObject({ value: 9, method: 'field' });
  });
});

describe('street facts from OpenStreetMap tags', () => {
  const way = (tags: Record<string, string>, y = 0) => ({ tags, coordinates: [P(-10, y), P(70, y)] });

  it('reads metre widths only', () => {
    expect(parseOsmWidth('7')).toBe(7);
    expect(parseOsmWidth('7,5 m')).toBe(7.5);
    expect(parseOsmWidth("20'")).toBeNull();
    expect(parseOsmWidth('geniş')).toBeNull();
    expect(parseOsmWidth(undefined)).toBeNull();
  });

  it('uses a sidewalk width tag first, the narrowest side', () => {
    const f = streetFactsFromMap(street, [way({ highway: 'residential', name: 'Kale Sokak', width: '6', 'sidewalk:left:width': '1.8', 'sidewalk:right:width': '2.4' })], 11);
    expect(f).toEqual({ street_name: 'Kale Sokak', carriageway_m: 6, sidewalk_m: 1.8, sidewalk_source: 'OpenStreetMap kaldırım genişliği etiketi', has_sidewalk: 'unknown' });
  });

  it('halves what the tagged carriageway leaves between the buildings, and picks the street nearest to the line', () => {
    const far = way({ highway: 'primary', width: '20' }, 25);
    const f = streetFactsFromMap(street, [far, way({ highway: 'residential', width: '6', sidewalk: 'both' })], 11);
    expect(f).toMatchObject({ carriageway_m: 6, sidewalk_m: 2.5, sidewalk_source: SIDEWALK_DERIVED_SOURCE, has_sidewalk: 'yes' });
  });

  it('skips a cross street that is nearer to the middle of the line, and takes the street running alongside', () => {
    const cross = { tags: { highway: 'residential', name: 'Çapraz Sokak', width: '9' }, coordinates: [P(30, -30), P(30, 30)] };
    const along = way({ highway: 'residential', name: 'Kale Sokak', width: '6' }, 4);
    expect(streetFactsFromMap(street, [cross, along], 11)).toMatchObject({ street_name: 'Kale Sokak', carriageway_m: 6 });
  });

  it('gives unknown rather than a wrong neighbour when no street runs alongside the line', () => {
    const cross = { tags: { highway: 'residential', name: 'Çapraz Sokak', width: '9' }, coordinates: [P(30, -30), P(30, 30)] };
    const neighbour = way({ highway: 'residential', name: 'Komşu Sokak', width: '8' }, 30);
    expect(streetFactsFromMap(street, [cross, neighbour], 11)).toMatchObject({ street_name: null, carriageway_m: null, sidewalk_m: null });
  });

  it('gives no sidewalk without tags, without a road width, or where the map says there is none', () => {
    expect(streetFactsFromMap(street, [way({ highway: 'residential' })], 11).sidewalk_m).toBeNull();
    expect(streetFactsFromMap(street, [way({ highway: 'residential', width: '6' })], null).sidewalk_m).toBeNull();
    expect(streetFactsFromMap(street, [way({ highway: 'residential', width: '6', sidewalk: 'no' })], 11)).toMatchObject({ sidewalk_m: null, has_sidewalk: 'no' });
    expect(streetFactsFromMap(street, [], 11).street_name).toBeNull();
  });

  it('turns the map sidewalk into a labelled map measurement that typed values override', () => {
    const geometry = { site: street, sections: [], protected: [], excluded_intervals: [], map_sidewalk: { width_m: 2.5, from: 'derived' as const } };
    const params = { ...DESIGN_PARAM_DEFAULTS, street_use: 'residential' as const };
    const r = computeMeasurements(geometry, 'corridor', params, []);
    if (!r.ok) throw new Error('measure');
    expect(r.value.measurements.find((m) => m.key === 'sidewalk_width_min')).toMatchObject({ value: 2.5, method: 'map', source: SIDEWALK_DERIVED_SOURCE });
    const typed = computeMeasurements(geometry, 'corridor', params, [{ key: 'sidewalk_width_min', value: 1.6, unit: 'm', note: null }]);
    if (!typed.ok) throw new Error('measure');
    expect(typed.value.measurements.find((m) => m.key === 'sidewalk_width_min')).toMatchObject({ value: 1.6, method: 'field' });
  });
});

describe('photo widths in the measurements', () => {
  const params = { ...DESIGN_PARAM_DEFAULTS, street_use: 'residential' as const };
  it('fill the sidewalk and road width only where the map and tape give nothing, and are labelled', () => {
    const photoOnly = computeMeasurements({ site: street, sections: [], protected: [], excluded_intervals: [], photo_widths: { sidewalk_m: 2.1, road_m: 12 } }, 'corridor', params, []);
    if (!photoOnly.ok) throw new Error('measure');
    const get = (key: string) => photoOnly.value.measurements.find((m) => m.key === key);
    expect(get('sidewalk_width_min')).toMatchObject({ value: 2.1, method: 'ai_observation', source: 'Fotoğraftan yapay zekâ tahmini' });
    expect(get('road_width')).toMatchObject({ value: 12, method: 'ai_observation' });
    const withMap = computeMeasurements({ site: street, sections: [], protected: [], excluded_intervals: [], photo_widths: { sidewalk_m: 1.2, road_m: null }, map_sidewalk: { width_m: 2.5, from: 'osm_tag' } }, 'corridor', params, []);
    if (!withMap.ok) throw new Error('measure');
    expect(withMap.value.measurements.find((m) => m.key === 'sidewalk_width_min')).toMatchObject({ value: 2.5, method: 'map', conflict_with: ['ai_observation'] });
  });
});
