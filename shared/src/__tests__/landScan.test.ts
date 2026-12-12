import { describe, expect, it } from 'vitest';
import {
  AGRI_MAX_SLOPE_PCT, LandScanSchema, SCAN_PARAMETERS, TREE_MAX_SLOPE_PCT, WATER_NEAR_M, addScanFeature, buildScanGrid, cellSlopes,
  checkScanArea, classifyCell, classifyOsmTags, emptyScanFeatures, expandBBox, pointInRing, scanClimateNotes, scanLand, slopeClassTr,
  CLIMATE_SOURCE, type ClimateSummary, type Position, type ScanBBox,
} from '../index.js';

const LAT = 39.9, LON = 32.8;
const M_LAT = 1 / 111_195, M_LON = 1 / (111_195 * Math.cos((LAT * Math.PI) / 180));
/** Point x metres east and y metres north of the region's south-west corner. */
const P = (x: number, y: number): Position => [LON + x * M_LON, LAT + y * M_LAT];
const rect = (x: number, y: number, w: number, h: number): Position[] => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)];
/** 1 km × 1 km region: a 10 × 10 grid of 100 m cells. */
const BBOX: ScanBBox = { south: LAT, west: LON, north: LAT + 1000 * M_LAT, east: LON + 1000 * M_LON };

const climate = (aridity: number | null): ClimateSummary => ({
  source: CLIMATE_SOURCE, period: { start: '2016-01-01', end: '2025-12-31' }, annual_precip_mm: 410, summer_precip_mm: 40,
  hottest_month_mean_max_c: 30.5, coldest_month_mean_min_c: -3.1, abs_min_c: -15.2, hot_days_over_30_per_year: 42.4,
  aridity_index: aridity, grid_note: '~25 km ızgara, kentsel mikroklima yansımaz',
});
const base = { slope_pct: 3, water_distance_m: 200, built_share: 0, water_share: 0, forest_share: 0, farm_share: 0, aridity_index: 0.4 };

describe('land scan grid and limits', () => {
  it('splits a 1 km square into 10 × 10 cells of about 100 m, row 0 on the north edge', () => {
    const grid = buildScanGrid(BBOX);
    expect(grid.rows).toBe(10);
    expect(grid.cols).toBe(10);
    expect(grid.cell_size_m).toBe(100);
    expect(grid.cells[0]!.bounds.north).toBeCloseTo(BBOX.north, 9);
    expect(grid.cells[99]!.bounds.south).toBeCloseTo(BBOX.south, 9);
  });

  it('keeps a long thin region within 10 cells on its long side', () => {
    const grid = buildScanGrid({ ...BBOX, north: LAT + 300 * M_LAT, east: LON + 2000 * M_LON });
    expect(grid.cols).toBe(10);
    expect(grid.rows).toBe(2);
  });

  it('refuses regions over 4 km² and under 0.01 km² in plain Turkish', () => {
    expect(checkScanArea(BBOX)).toEqual({ ok: true, area_km2: expect.closeTo(1, 2) });
    const big = checkScanArea({ ...BBOX, north: LAT + 3000 * M_LAT, east: LON + 3000 * M_LON });
    expect(big.ok).toBe(false);
    expect(!big.ok && big.message_tr).toContain('en fazla 4 km²');
    expect(checkScanArea({ ...BBOX, north: LAT + 50 * M_LAT, east: LON + 50 * M_LON }).ok).toBe(false);
  });

  it('grows the box by a distance for the water search', () => {
    const grown = expandBBox(BBOX, 1500);
    expect((BBOX.south - grown.south) / M_LAT).toBeCloseTo(1500, 0);
    expect((grown.east - BBOX.east) / M_LON).toBeCloseTo(1500, 0);
  });
});

describe('slope from cell elevations', () => {
  it('is 0 on flat ground and 10 % on a steady 10 m rise per 100 m', () => {
    expect(cellSlopes([5, 5, 5, 5], 2, 2, 100, 100)).toEqual([0, 0, 0, 0]);
    // Rising eastwards: columns 0, 10, 20 m.
    const slopes = cellSlopes([0, 10, 20, 0, 10, 20], 2, 3, 100, 100);
    for (const s of slopes) expect(s).toBeCloseTo(10, 6);
  });

  it('is null where the elevation is unknown, and never invented for a single cell', () => {
    expect(cellSlopes([null, 10, 20, 30], 2, 2, 100, 100)[0]).toBeNull();
    expect(cellSlopes([12], 1, 1, 100, 100)).toEqual([null]);
  });

  it('names slopes with the FAO HWSD class bounds', () => {
    expect(slopeClassTr(1)).toBe('düz');
    expect(slopeClassTr(8)).toBe('orta eğimli');
    expect(slopeClassTr(20)).toBe('dik');
    expect(slopeClassTr(50)).toBe('sarp');
  });
});

describe('OpenStreetMap tags', () => {
  it('maps water, built-up, forest and farmland tags, and ignores the rest', () => {
    expect(classifyOsmTags({ waterway: 'stream' }, 'line')).toBe('water_line');
    expect(classifyOsmTags({ natural: 'water' }, 'area')).toBe('water_area');
    expect(classifyOsmTags({ man_made: 'water_well' }, 'point')).toBe('water_point');
    expect(classifyOsmTags({ natural: 'spring' }, 'point')).toBe('water_point');
    expect(classifyOsmTags({ building: 'yes' }, 'area')).toBe('built');
    expect(classifyOsmTags({ landuse: 'industrial' }, 'area')).toBe('built');
    expect(classifyOsmTags({ landuse: 'forest' }, 'area')).toBe('forest');
    expect(classifyOsmTags({ natural: 'wood' }, 'area')).toBe('forest');
    expect(classifyOsmTags({ landuse: 'orchard' }, 'area')).toBe('farm');
    expect(classifyOsmTags({ highway: 'primary' }, 'line')).toBeNull();
    expect(classifyOsmTags({ building: 'yes' }, 'line')).toBeNull();
  });

  it('drops rings too short to be areas', () => {
    const f = emptyScanFeatures();
    addScanFeature(f, 'built', [P(0, 0), P(1, 1)]);
    addScanFeature(f, 'farm', rect(0, 0, 10, 10));
    expect(f.built_areas).toHaveLength(0);
    expect(f.farm_areas).toHaveLength(1);
    expect(pointInRing(P(5, 5), rect(0, 0, 10, 10))).toBe(true);
    expect(pointInRing(P(15, 5), rect(0, 0, 10, 10))).toBe(false);
  });
});

describe('classifying a cell', () => {
  it('excludes water, built-up land and existing forest first', () => {
    expect(classifyCell({ ...base, water_share: 0.6 })).toMatchObject({ class: 'unsuitable', reasons_tr: [expect.stringContaining('su yüzeyi')] });
    expect(classifyCell({ ...base, built_share: 0.5 })).toMatchObject({ class: 'unsuitable', reasons_tr: [expect.stringContaining('yapılaşmış')] });
    // A cell that is 40 % built is not offered for a field or a grove; 20 % still is, with a note.
    expect(classifyCell({ ...base, built_share: 0.4 })).toMatchObject({ class: 'unsuitable', reasons_tr: [expect.stringContaining('bütünlüklü açık alan kalmıyor')] });
    expect(classifyCell({ ...base, built_share: 0.2 }).class).not.toBe('unsuitable');
    expect(classifyCell({ ...base, forest_share: 0.8 })).toMatchObject({ class: 'unsuitable', existing: 'forest', reasons_tr: [expect.stringContaining('korunmalı')] });
  });

  it('gives gentle land near water to agriculture, and flags mapped farmland', () => {
    const cell = classifyCell({ ...base, farm_share: 0.7 });
    expect(cell.class).toBe('agriculture');
    expect(cell.existing).toBe('farmland');
    expect(cell.reasons_tr.join(' ')).toContain('Sulama suyuna yakın');
    expect(cell.reasons_tr.join(' ')).toContain('zaten tarım arazisi');
  });

  it('sends dry land far from water to trees, and humid land to agriculture without nearby water', () => {
    const far = classifyCell({ ...base, water_distance_m: WATER_NEAR_M + 1 });
    expect(far.class).toBe('trees');
    expect(far.reasons_tr.join(' ')).toContain('kuyu veya sulama hattı');
    expect(classifyCell({ ...base, water_distance_m: null, aridity_index: 0.8 }).class).toBe('agriculture');
    expect(classifyCell({ ...base, water_distance_m: null, aridity_index: 0.1 }).class).toBe('unsuitable');
  });

  it('uses the slope limits: above 12 % trees, above 45 % nothing', () => {
    expect(classifyCell({ ...base, slope_pct: AGRI_MAX_SLOPE_PCT }).class).toBe('agriculture');
    expect(classifyCell({ ...base, slope_pct: AGRI_MAX_SLOPE_PCT + 1 }).class).toBe('trees');
    expect(classifyCell({ ...base, slope_pct: TREE_MAX_SLOPE_PCT + 1 })).toMatchObject({ class: 'unsuitable', reasons_tr: [expect.stringContaining('erozyon')] });
  });

  it('says plainly when slope or climate is unknown, and assumes irrigation is needed', () => {
    const cell = classifyCell({ ...base, slope_pct: null, aridity_index: null, water_distance_m: 900 });
    expect(cell.class).toBe('trees');
    expect(cell.reasons_tr.join(' ')).toContain('Eğim bilinmiyor');
    expect(cell.reasons_tr.join(' ')).toContain('İklim verisi alınamadı');
  });

  it('every threshold has a source or the prototype label', () => {
    for (const p of SCAN_PARAMETERS) expect(p.url !== null || p.note_tr.includes('Prototip parametresi')).toBe(true);
  });
});

describe('scanLand', () => {
  const features = emptyScanFeatures();
  // A stream along the west edge, a village block in the north-east, a forest in the south-east.
  features.water_lines.push([P(0, -100), P(0, 1100)]);
  features.built_areas.push(rect(700, 700, 300, 300));
  features.forest_areas.push(rect(700, 0, 300, 300));
  features.farm_areas.push(rect(0, 0, 300, 1000));
  const flat = Array.from({ length: 100 }, () => 900);

  it('classifies the region, explains each cell and passes the schema', () => {
    const result = scanLand({ bbox: BBOX, features, elevations: flat, climate: climate(0.4) });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const scan = result.value;
    expect(LandScanSchema.safeParse(scan).success).toBe(true);
    expect(scan.cells).toHaveLength(100);
    const at = (row: number, col: number) => scan.cells.find((c) => c.row === row && c.col === col)!;
    expect(at(5, 0)).toMatchObject({ class: 'agriculture', existing: 'farmland', slope_pct: 0 });
    expect(at(0, 9)).toMatchObject({ class: 'unsuitable', built_share: 1 });
    expect(at(9, 9)).toMatchObject({ class: 'unsuitable', existing: 'forest' });
    expect(at(5, 6)).toMatchObject({ class: 'trees' });
    expect(at(5, 6).water_distance_m).toBeCloseTo(650, -1);
    expect(scan.counts.agriculture + scan.counts.trees + scan.counts.unsuitable).toBe(100);
    expect(scan.notes_tr[0]).toContain('Ön tarama, kesin tespit değil');
    expect(scan.data_status).toEqual({ map: true, elevation: true, climate: true });
    expect(result.warnings).toEqual([]);
  });

  it('still screens without elevation or climate, and says so', () => {
    const result = scanLand({ bbox: BBOX, features, elevations: null, climate: null });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.cells.every((c) => c.slope_pct === null && c.elevation_m === null)).toBe(true);
    expect(result.value.data_status).toEqual({ map: true, elevation: false, climate: false });
    expect(result.value.notes_tr.join(' ')).toContain('eğim hesaba katılmadı');
    expect(result.warnings).toHaveLength(2);
  });

  it('without map data, still screens on slope and climate and says what is unknown', () => {
    const result = scanLand({ bbox: BBOX, features: null, elevations: flat, climate: climate(0.4) });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.data_status.map).toBe(false);
    expect(result.value.cells.every((c) => c.water_distance_m === null && c.built_share === 0 && c.existing === null)).toBe(true);
    // Semi-arid and no known water: trees, never agriculture.
    expect(result.value.counts).toEqual({ agriculture: 0, trees: 100, unsuitable: 0 });
    expect(result.value.cells[0]!.reasons_tr.join(' ')).toContain('Harita verisi alınamadı');
    expect(result.value.notes_tr[0]).toContain('yalnız eğim ve iklime dayanıyor');
    expect(result.warnings[0]).toContain('Harita verisi alınamadı');
    const humid = scanLand({ bbox: BBOX, features: null, elevations: flat, climate: climate(0.8) });
    expect(humid.ok && humid.value.counts.agriculture).toBe(100);
    const steep = classifyCell({ ...base, slope_pct: 20, map_missing: true });
    expect(steep.class).toBe('trees');
  });

  it('fails without map and elevation data or with a bad region, never throws', () => {
    expect(scanLand({ bbox: BBOX, features: null, elevations: null, climate: null })).toMatchObject({ ok: false, errors: [{ code: 'MAP_DATA_UNAVAILABLE' }] });
    expect(scanLand({ bbox: BBOX, features: null, elevations: Array.from({ length: 100 }, () => null), climate: null }).ok).toBe(false);
    expect(scanLand({ bbox: { ...BBOX, north: BBOX.south - 1 }, features, elevations: null, climate: null })).toMatchObject({ ok: false, errors: [{ code: 'INVALID_BBOX' }] });
  });

  it('is deterministic', () => {
    const a = scanLand({ bbox: BBOX, features, elevations: flat, climate: climate(0.4) });
    const b = scanLand({ bbox: BBOX, features, elevations: flat, climate: climate(0.4) });
    expect(a).toEqual(b);
  });
});

describe('climate notes', () => {
  it('describes the region in plain Turkish from the summary only', () => {
    const notes = scanClimateNotes(climate(0.4)).join(' ');
    expect(notes).toContain('yarı kurak');
    expect(notes).toContain('410 mm');
    expect(notes).toContain('42 gün');
    expect(notes).toContain('-15,2 °C');
    expect(scanClimateNotes(null)[0]).toContain('alınamadı');
  });
});
