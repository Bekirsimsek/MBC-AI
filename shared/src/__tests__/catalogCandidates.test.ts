import { describe, expect, it } from 'vitest';
import plants from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventions from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import candidates from '../../../server/data/catalog/candidates/plants-tr.json' with { type: 'json' };
import streetFixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import { AnalysisSchema, filterPlants, validateCatalog } from '../index.js';

// Candidate Türkiye species (server/data/catalog/candidates/plants-tr.json) are NOT loaded by the server.
// They must still pass the same S2 validator as the live catalog, so promoting them later is a file move, not a schema change.
describe('Türkiye candidate plant records', () => {
  const merged = validateCatalog([...plants, ...candidates], interventions);

  it('pass validateCatalog together with the live catalog (schema, unique ids, numeric sources)', () => {
    if (!merged.ok) throw new Error(merged.errors.map((e) => e.message_tr).join('\n'));
    expect(merged.ok).toBe(true);
  });

  it('use a tr_ id prefix and name exactly one example species each', () => {
    for (const p of candidates) {
      expect(p.id.startsWith('tr_')).toBe(true);
      expect(p.example_species).toHaveLength(1);
    }
  });

  it('every source is https and every non-null classification is sourced', () => {
    if (!merged.ok) return;
    const ids = new Set(candidates.map((c) => c.id));
    for (const p of merged.value.plants.filter((r) => ids.has(r.id))) {
      const fields = new Set(p.sources.map((s) => s.field));
      for (const s of p.sources) expect(s.url.startsWith('https://')).toBe(true);
      if (p.water_need !== null) expect(fields.has('water_need')).toBe(true);
      if (p.maintenance !== null) expect(fields.has('maintenance')).toBe(true);
      if (p.light.length > 0) expect(fields.has('light')).toBe(true);
      if (p.native_tr !== 'unknown') expect(fields.has('native_tr')).toBe(true);
      if (p.invasive_risk !== 'unknown') expect(fields.has('invasive_risk')).toBe(true);
      if (p.allergen_note !== null) expect(fields.has('allergen_note')).toBe(true);
      if (p.edible === 'yes') expect(fields.has('edible')).toBe(true);
      if (p.planting_height_m !== null) expect(fields.has('planting_height_m')).toBe(true);
      if (p.growth_rate !== null) expect(fields.has('growth_rate')).toBe(true);
      if (p.type === 'tree') expect(p.min_strip_width_m).not.toBeNull();
    }
  });

  it('run through filterPlants with a reason for every record', () => {
    if (!merged.ok) return;
    const analysis = AnalysisSchema.parse(streetFixture);
    const ids = new Set(candidates.map((c) => c.id));
    const records = merged.value.plants.filter((r) => ids.has(r.id));
    const result = filterPlants(records, analysis.climate, {
      mode: analysis.mode,
      candidate_strip_width_m: analysis.measurements.find((m) => m.key === 'candidate_strip_width')?.value ?? null,
      irrigation: analysis.params.irrigation,
      light: analysis.params.light,
    });
    expect(result).toHaveLength(records.length);
    for (const c of result) expect(c.reasons.length).toBeGreaterThan(0);
  });
});
