import { describe, expect, it } from 'vitest';
import { PlantCandidateSchema, filterPlants, type PlantContext } from '../index.js';
import { climate, plant } from './catalogFactories.js';

const ctx: PlantContext = { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'no', light: 'sun' };

describe('T14 · plant filter, cold rule', () => {
  it('abs_min −8 °C and plant min_temp −5 °C → excluded with a reason', () => {
    const [c] = filterPlants([plant({ min_temp_c: -5 })], climate({ abs_min_c: -8 }), ctx);
    expect(c!.fit).toBe('excluded');
    expect(c!.reasons.join(' ')).toMatch(/Soğuk: bitki en fazla -5 °C/);
    expect(PlantCandidateSchema.safeParse(c).success).toBe(true);
  });

  it('within the 2 °C margin it passes', () => {
    const [c] = filterPlants([plant({ min_temp_c: -6 })], climate({ abs_min_c: -8 }), ctx);
    expect(c!.fit).toBe('suitable');
    expect(c!.reasons.join(' ')).toMatch(/Soğuk dayanımı uygun/);
  });

  it('does not apply winter hardiness to an annual vegetable', () => {
    const [c] = filterPlants([plant({ type: 'vegetable', min_temp_c: null })], climate({ abs_min_c: -20 }), ctx);
    expect(c!.fit).toBe('suitable');
    expect(c!.reasons.join(' ')).toMatch(/kış dayanımı aranmaz/);
  });
});

describe('plant filter rules', () => {
  it('a fully known, fitting record is suitable and still carries the site-check reason', () => {
    const [c] = filterPlants([plant()], climate(), ctx);
    expect(c!.fit).toBe('suitable');
    expect(c!.reasons.at(-1)).toMatch(/Saha kontrolü gerekir/);
    expect(c!.count).toBeNull();
  });

  it('high water need in a dry climate without irrigation is excluded; with irrigation it is not', () => {
    const dry = climate({ aridity_index: 0.3 });
    expect(filterPlants([plant({ water_need: 'high' })], dry, ctx)[0]!.fit).toBe('excluded');
    expect(filterPlants([plant({ water_need: 'high' })], dry, { ...ctx, irrigation: 'yes' })[0]!.fit).toBe('suitable');
  });

  it('corridor: a plant wider than the strip is excluded; width does not matter in polygon mode', () => {
    const tree = plant({ type: 'tree', min_strip_width_m: 1.5 });
    const corridor: PlantContext = { ...ctx, mode: 'corridor', candidate_strip_width_m: 0.6 };
    const [c] = filterPlants([tree], climate(), corridor);
    expect(c!.fit).toBe('excluded');
    expect(c!.reasons.join(' ')).toMatch(/Genişlik: en az 1,5 m/);
    expect(filterPlants([tree], climate(), ctx)[0]!.fit).toBe('suitable');
  });

  it('known site light not in the record excludes; unknown light only makes it conditional', () => {
    const sunOnly = plant({ light: ['sun'] });
    expect(filterPlants([sunOnly], climate(), { ...ctx, light: 'shade' })[0]!.fit).toBe('excluded');
    expect(filterPlants([sunOnly], climate(), { ...ctx, light: 'unknown' })[0]!.fit).toBe('conditional');
  });

  it('invasive risk always excludes', () => {
    expect(filterPlants([plant({ invasive_risk: 'yes' })], climate(), ctx)[0]!.fit).toBe('excluded');
  });

  it('null catalog fields never exclude; they make the record conditional with "doğrulanmadı"', () => {
    const [c] = filterPlants([plant({ min_temp_c: null, water_need: null })], climate(), ctx);
    expect(c!.fit).toBe('conditional');
    expect(c!.reasons.filter((r) => /doğrulanmadı/.test(r))).toHaveLength(2);
  });

  it('T17 (plant part): without climate every candidate is at most conditional', () => {
    const out = filterPlants([plant(), plant({ id: 'b', water_need: 'high' })], null, ctx);
    expect(out.map((c) => c.fit)).toEqual(['conditional', 'conditional']);
    expect(out[0]!.reasons[0]).toMatch(/İklim verisi yok/);
  });

  it('a hard exclusion still wins when climate is missing', () => {
    expect(filterPlants([plant({ invasive_risk: 'yes' })], null, ctx)[0]!.fit).toBe('excluded');
  });
});
