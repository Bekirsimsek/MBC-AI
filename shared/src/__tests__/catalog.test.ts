import { describe, expect, it } from 'vitest';
import plants from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventions from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import streetFixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import lotFixture from '../../fixtures/lot.analysis.json' with { type: 'json' };
import { AiInterventionIdSchema } from '../aiSchema.js';
import { AnalysisSchema, ScenarioSchema, buildScenarios, filterPlants, validateCatalog } from '../index.js';

// The sourced catalog (server/data/catalog) must always pass the S2 validator the server uses at start-up.
describe('sourced catalog files', () => {
  const result = validateCatalog(plants, interventions);

  it('passes validateCatalog with no errors', () => {
    if (!result.ok) throw new Error(result.errors.map((e) => e.message_tr).join('\n'));
    expect(result.ok).toBe(true);
  });

  it('has 12–20 plant records (docs/plan.md) and every record names an example species', () => {
    if (!result.ok) return;
    expect(result.value.plants.length).toBeGreaterThanOrEqual(12);
    expect(result.value.plants.length).toBeLessThanOrEqual(20);
    for (const p of result.value.plants) expect(p.example_species.length).toBeGreaterThan(0);
  });

  it('covers exactly the intervention ids the AI schema allows, plus the user-chosen land uses', () => {
    if (!result.ok) return;
    // urban_agriculture is chosen by the user for a lot, never recommended by the photo model.
    const allowed = [...AiInterventionIdSchema.options, 'urban_agriculture'].sort();
    expect(result.value.interventions.map((i) => i.id).sort()).toEqual(allowed);
  });

  it('every source is an https URL and every non-null classification is sourced', () => {
    if (!result.ok) return;
    for (const p of result.value.plants) {
      const fields = new Set(p.sources.map((s) => s.field));
      for (const s of p.sources) expect(s.url.startsWith('https://')).toBe(true);
      if (p.water_need !== null) expect(fields.has('water_need')).toBe(true);
      if (p.maintenance !== null) expect(fields.has('maintenance')).toBe(true);
      if (p.light.length > 0) expect(fields.has('light')).toBe(true);
      if (p.native_tr !== 'unknown') expect(fields.has('native_tr')).toBe(true);
      if (p.invasive_risk !== 'unknown') expect(fields.has('invasive_risk')).toBe(true);
      if (p.allergen_note !== null) expect(fields.has('allergen_note')).toBe(true);
      if (p.edible === 'yes') expect(fields.has('edible')).toBe(true);
      if (p.greenhouse === 'yes') expect(fields.has('greenhouse')).toBe(true);
      if (p.pollinator === 'yes') expect(fields.has('pollinator')).toBe(true);
      if (p.planting_height_m !== null) expect(fields.has('planting_height_m')).toBe(true);
      if (p.growth_rate !== null) expect(fields.has('growth_rate')).toBe(true);
      if (p.spacing_m !== null) expect(fields.has('spacing_m')).toBe(true);
    }
  });

  it('every tree has a sourced strip width so a narrow corridor never forces a tree', () => {
    if (!result.ok) return;
    for (const p of result.value.plants.filter((r) => r.type === 'tree')) expect(p.min_strip_width_m).not.toBeNull();
  });
});

describe('sourced catalog through the C7 engines', () => {
  const catalog = validateCatalog(plants, interventions);
  if (!catalog.ok) throw new Error('catalog invalid');
  const { plants: records, interventions: catalogInterventions } = catalog.value;

  for (const fixture of [streetFixture, lotFixture]) {
    const analysis = AnalysisSchema.parse(fixture);
    it(`${analysis.id}: filter + scenarios run on the real catalog and stay consistent`, () => {
      const strip = analysis.measurements.find((m) => m.key === 'candidate_strip_width')?.value ?? null;
      const candidates = filterPlants(records, analysis.climate, {
        mode: analysis.mode,
        candidate_strip_width_m: strip,
        irrigation: analysis.params.irrigation,
        light: analysis.params.light,
      });
      expect(candidates).toHaveLength(records.length);
      for (const c of candidates) expect(c.reasons.length).toBeGreaterThan(0);

      const result = buildScenarios({
        mode: analysis.mode,
        goal: analysis.goal,
        params: analysis.params,
        measurements: analysis.measurements,
        excluded_intervals: analysis.geometry?.excluded_intervals ?? [],
        climate: analysis.climate,
        plant_candidates: candidates,
        interventions: catalogInterventions,
      });
      if (!result.ok) throw new Error(result.errors.map((e) => e.message_tr).join('\n'));
      for (const s of result.value.scenarios) {
        expect(ScenarioSchema.safeParse(s).success).toBe(true);
        expect(s.valid).toBe(s.checks.every((c) => c.passed));
      }
      if (analysis.mode === 'corridor' && strip !== null && strip < 1) {
        // Every sourced tree needs at least 1 m of soil (Yaya Yolları Yönetmeliği m.10/2): no tree on a narrow strip.
        for (const c of candidates.filter((p) => p.type === 'tree')) expect(c.fit).toBe('excluded');
        for (const s of result.value.scenarios)
          expect(s.allocations.some((a) => a.intervention_id === 'tree_planting')).toBe(false);
      }
    });
  }

  it('a cold site excludes the frost-tender evergreen shrub with a reason', () => {
    const cold = { ...AnalysisSchema.parse(lotFixture).climate!, abs_min_c: -20 };
    const [viburnum] = filterPlants(
      records.filter((r) => r.id === 'shrub_evergreen'),
      cold,
      { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'unknown', light: 'unknown' },
    );
    expect(viburnum!.fit).toBe('excluded');
    expect(viburnum!.reasons.join(' ')).toMatch(/Soğuk/);
  });
});
