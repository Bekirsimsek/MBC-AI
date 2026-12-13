import { describe, expect, it } from 'vitest';
import lotFixture from '../../fixtures/lot.analysis.json' with { type: 'json' };
import streetFixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import {
  AnalysisSchema, CARBON_SEQUESTRATION_KG_C_PER_M2_YR, CO2_PER_C, buildScenarios, coveredLength, crownUnion, defaultLotTree, ecoCard,
  filterPlants, streetPlan, validateCatalog, type Analysis,
} from '../index.js';
import { climate } from './catalogFactories.js';
import { rect } from './helpers.js';

const catalog = validateCatalog(plantsJson, interventionsJson);
if (!catalog.ok) throw new Error('catalog');
const { plants, interventions } = catalog.value;

function lot(w: number, h: number, extra: Partial<Analysis['params']> = { land_use: 'trees', tree_kind: 'non_fruit' }, precip: number | null = 600): Analysis {
  const base = AnalysisSchema.parse(JSON.parse(JSON.stringify(lotFixture))) as Analysis;
  const candidates = filterPlants(plants, climate(), { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'no', light: 'sun' });
  return { ...base, climate: climate({ annual_precip_mm: precip }), plant_candidates: candidates,
    params: { ...base.params, ...extra },
    measurements: base.measurements.map((m) => (m.key === 'site_area' || m.key === 'candidate_area' ? { ...m, value: w * h } : m)),
    geometry: { ...base.geometry!, site: rect(0, 0, w, h), protected: [] } };
}

function street(): Analysis {
  const base = AnalysisSchema.parse(JSON.parse(JSON.stringify(streetFixture))) as Analysis;
  const clim = climate({ annual_precip_mm: 800 });
  const measurements = base.measurements.map((m) =>
    m.key === 'sidewalk_width_min' || m.key === 'sidewalk_width_max' ? { ...m, value: 3.5 }
      : m.key === 'candidate_strip_width' ? { ...m, value: 1.5 } : m.key === 'candidate_area' ? { ...m, value: 30 } : m);
  const plant_candidates = filterPlants(plants, clim, { mode: 'corridor', candidate_strip_width_m: 1.5, irrigation: 'no', light: 'sun' });
  const run = buildScenarios({ mode: 'corridor', goal: 'balanced', params: base.params, measurements, excluded_intervals: [], climate: clim,
    plant_candidates, interventions, photo_facts: null });
  if (!run.ok) throw new Error('scenarios');
  return { ...base, climate: clim, measurements, plant_candidates, scenarios: run.value.scenarios };
}

describe('eco card geometry helpers', () => {
  it('counts overlapping crowns along a sidewalk once and clips to the street', () => {
    expect(coveredLength([5, 10], 4, 20)).toBe(13); // [1,9] ∪ [6,14]
    expect(coveredLength([1], 3, 10)).toBe(4); // clipped at 0
    expect(coveredLength([], 3, 10)).toBe(0);
  });

  it('measures a crown union on a grid close to π r²', () => {
    const one = crownUnion([[0, 0]], 5, { minX: -5, maxX: 5, minY: -5, maxY: 5 }, () => true);
    expect(Math.abs(one.canopy_m2 - Math.PI * 25)).toBeLessThan(1);
    const same = crownUnion([[0, 0], [0, 0]], 5, { minX: -5, maxX: 5, minY: -5, maxY: 5 }, () => true);
    expect(same.canopy_m2).toBe(one.canopy_m2);
  });
});

describe('eco card', () => {
  it('lot with trees: shade, carbon and rain come from the layout, the catalog crown and the precipitation', () => {
    const a = lot(60, 40);
    const card = ecoCard(a)!;
    const pick = defaultLotTree(a)!;
    expect(card.numbers.tree_count).toBe(pick.count);
    expect(card.rows.map((r) => r.id)).toEqual(['shade', 'carbon', 'water', 'pollinator']);
    expect(card.numbers.shade_share!).toBeGreaterThan(0);
    expect(card.numbers.shade_share!).toBeLessThanOrEqual(1);
    // CO₂ per year = canopy × 0,28 kg C × 44/12 (within rounding of the canopy figure).
    expect(Math.abs(card.numbers.co2_kg_per_year! - card.numbers.canopy_m2! * CARBON_SEQUESTRATION_KG_C_PER_M2_YR * CO2_PER_C)).toBeLessThan(2);
    expect(card.numbers.rain_m3_per_year).toBe(Math.round((600 * 2400) / 1000));
    expect(card.rows.find((r) => r.id === 'carbon')!.method).toContain('ABD kent ortalaması');
    expect(card.notes[0]).toContain('tahmindir');
  });

  it('unknown precipitation is "bilinmiyor" (null), never 0', () => {
    const card = ecoCard(lot(60, 40, undefined, null))!;
    expect(card.numbers.rain_m3_per_year).toBeNull();
    expect(card.rows.find((r) => r.id === 'water')!.value).toBeNull();
  });

  it('greenhouse: no trees (known zero), rain is the roof catch, crops have no pollinator source', () => {
    const card = ecoCard(lot(30, 20, { land_use: 'agriculture', farming: 'greenhouse' }))!;
    expect(card.numbers.tree_count).toBe(0);
    expect(card.numbers.shade_share).toBe(0);
    expect(card.rows.find((r) => r.id === 'carbon')!.value).toBe('Ağaç yok');
    expect(card.rows.find((r) => r.id === 'water')!.meaning).toContain('Sera çatısına');
    expect(card.numbers.pollinator_plants).toBe(0);
  });

  it('street: tree count matches the plan, shade is the covered share of the sidewalk', () => {
    const a = street();
    const plan = streetPlan(a)!;
    const card = ecoCard(a)!;
    expect(card.numbers.tree_count).toBe(plan.trees_m.length);
    expect(card.numbers.shade_share!).toBeGreaterThan(0);
    expect(card.numbers.shade_share!).toBeLessThanOrEqual(1);
    expect(card.numbers.design_plants).toBeGreaterThan(0);
  });

  it('pollinator flags in the catalog are sourced', () => {
    for (const p of plants.filter((x) => x.pollinator === 'yes')) expect(p.sources.some((s) => s.field === 'pollinator')).toBe(true);
    expect(plants.find((p) => p.id === 'perennial_pollinator')!.pollinator).toBe('yes');
  });

  it('is deterministic', () => {
    expect(ecoCard(lot(60, 40))).toEqual(ecoCard(lot(60, 40)));
  });
});

describe('soft area', () => {
  it('never counts planting twice (it also counts as permeable)', () => {
    const a = street();
    const s = a.scenarios.find((x) => x.valid)!;
    const card = ecoCard(a)!;
    expect(card.numbers.soft_area_m2!).toBeLessThanOrEqual(Math.round(s.metrics.candidate_used_m2));
  });
});
