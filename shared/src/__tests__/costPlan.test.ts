import { describe, expect, it } from 'vitest';
import lotFixture from '../../fixtures/lot.analysis.json' with { type: 'json' };
import streetFixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import {
  AnalysisSchema, TREE_CARE, buildScenarios, streetPlan, UNIT_PRICES, WATER_PER_TREE_L, YEAR1_WATERINGS, careSchedule, costEstimate, defaultLotTree, filterPlants,
  formatTry, validateCatalog, type Analysis,
} from '../index.js';
import { climate } from './catalogFactories.js';
import { rect } from './helpers.js';

const catalog = validateCatalog(plantsJson, interventionsJson);
if (!catalog.ok) throw new Error('catalog');
const { plants: catalogPlants, interventions } = catalog.value;
const plants = filterPlants(catalogPlants, climate(), { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'no', light: 'sun' });

function lot(w: number, h: number, tree_kind: 'fruit' | 'non_fruit' = 'non_fruit'): Analysis {
  const base = AnalysisSchema.parse(JSON.parse(JSON.stringify(lotFixture))) as Analysis;
  return { ...base, climate: climate({ hot_days_over_30_per_year: 40 }), plant_candidates: plants,
    params: { ...base.params, land_use: 'trees', tree_kind },
    geometry: { ...base.geometry!, site: rect(0, 0, w, h), protected: [] } };
}

/** Street fixture with a 3,5 m sidewalk and engine-built scenarios (as in streetDesign.test). */
function street(): Analysis {
  const base = AnalysisSchema.parse(JSON.parse(JSON.stringify(streetFixture))) as Analysis;
  const clim = climate({ hot_days_over_30_per_year: 144, summer_precip_mm: 25 });
  const measurements = base.measurements.map((m) =>
    m.key === 'sidewalk_width_min' || m.key === 'sidewalk_width_max' ? { ...m, value: 3.5 }
      : m.key === 'candidate_strip_width' ? { ...m, value: 1.5 } : m.key === 'candidate_area' ? { ...m, value: 30 } : m);
  const plant_candidates = filterPlants(catalogPlants, clim, { mode: 'corridor', candidate_strip_width_m: 1.5, irrigation: 'no', light: 'sun' });
  const run = buildScenarios({ mode: 'corridor', goal: 'balanced', params: base.params, measurements, excluded_intervals: [], climate: clim,
    plant_candidates, interventions, photo_facts: null });
  if (!run.ok) throw new Error('scenarios');
  return { ...base, climate: clim, measurements, plant_candidates, scenarios: run.value.scenarios };
}

describe('cost estimate', () => {
  it('counts street trees exactly as the street plan draws them', () => {
    const a = street();
    const est = costEstimate(a)!;
    expect(est.trees).toBe(streetPlan(a)!.trees_m.length);
    expect(est.trees).toBeGreaterThan(0);
    expect(est.basis_tr).toContain('Sokak planındaki adetler');
    expect(careSchedule(a)).toBe(TREE_CARE);
  });

  it('prices the lot trees with the sourced OGM sapling price and leaves unsourced lines unpriced', () => {
    const a = lot(40, 30);
    const trees = defaultLotTree(a)!.count;
    const est = costEstimate(a)!;
    expect(est.trees).toBe(trees);
    const sapling = est.lines.find((l) => l.id === 'tree_sapling')!;
    expect(sapling).toMatchObject({ quantity: trees, unit: 'adet', unit_price_try: 686, total_try: 686 * trees, user_price: false });
    expect(sapling.source_url).toBe(UNIT_PRICES.tree_sapling.source_url);
    expect(est.lines.find((l) => l.id === 'tree_planting_work')!.total_try).toBeNull();
    expect(est.unpriced).toEqual(['tree_planting_work', 'irrigation_water']);
    expect(est.priced_total_try).toBe(686 * trees);
  });

  it('computes year-1 water from the Fremont schedule: 30 waterings × 37,9 l per tree', () => {
    const est = costEstimate(lot(40, 30))!;
    expect(YEAR1_WATERINGS).toBe(30);
    expect(WATER_PER_TREE_L.year1).toBe(37.9);
    expect(est.year1_water_m3).toBeCloseTo((est.trees * 30 * 37.9) / 1000, 2);
  });

  it("uses the user's unit prices and adds them to the total", () => {
    const a = lot(40, 30);
    const est = costEstimate(a, { tree_planting_work: 1000, irrigation_water: 50 })!;
    const n = est.trees;
    expect(est.lines.find((l) => l.id === 'tree_planting_work')).toMatchObject({ total_try: 1000 * n, user_price: true, source_url: null });
    expect(est.unpriced).toEqual([]);
    expect(est.priced_total_try).toBe(686 * n + 1000 * n + Math.round(50 * est.year1_water_m3!));
    // A negative or non-number price is ignored.
    expect(costEstimate(a, { tree_sapling: -5 })!.lines[0]!.unit_price_try).toBe(686);
  });

  it('never applies the ornamental sapling price to fruit trees', () => {
    const est = costEstimate(lot(40, 30, 'fruit'));
    if (est) expect(est.lines.find((l) => l.id === 'tree_sapling')!.unit_price_try).toBeNull();
  });

  it('returns null when nothing is planned (a street analysis that is really a lot without land use)', () => {
    const a = { ...lot(40, 30), params: { ...lot(40, 30).params, land_use: null } } as Analysis;
    const est = costEstimate({ ...a, scenarios: [] });
    expect(est).toBeNull();
  });

  it('formats Turkish lira with dot thousands', () => {
    expect(formatTry(1234567)).toBe('1.234.567 ₺');
    expect(formatTry(686)).toBe('686 ₺');
  });
});

describe('care schedule', () => {
  it('gives three years of sourced tasks for trees', () => {
    const tasks = careSchedule(lot(40, 30))!;
    expect(tasks).toBe(TREE_CARE);
    expect(new Set(tasks.map((t) => t.year))).toEqual(new Set([1, 2, 3]));
    expect(tasks.every((t) => t.source_url.startsWith('https://'))).toBe(true);
    expect(tasks.some((t) => t.task_tr.includes('38 litre'))).toBe(true);
    expect(tasks.some((t) => t.task_tr.includes('76 litre'))).toBe(true);
  });
});
