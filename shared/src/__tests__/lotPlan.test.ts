import { describe, expect, it } from 'vitest';
import lotFixture from '../../fixtures/lot.analysis.json' with { type: 'json' };
import streetFixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import { AnalysisSchema, defaultLotTree, filterPlants, lotDesign, lotLayout, lotTreeCount, validateCatalog, type Analysis } from '../index.js';
import { climate } from './catalogFactories.js';
import { rect } from './helpers.js';

const catalog = validateCatalog(plantsJson, interventionsJson);
if (!catalog.ok) throw new Error('catalog');
const plants = filterPlants(catalog.value.plants, climate(), { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'no', light: 'sun' });

function lot(w: number, h: number, protectedRects: [number, number, number, number][] = []): Analysis {
  const base = AnalysisSchema.parse(JSON.parse(JSON.stringify(lotFixture))) as Analysis;
  return { ...base, climate: climate({ hot_days_over_30_per_year: 40 }), plant_candidates: plants,
    params: { ...base.params, land_use: 'trees', tree_kind: 'non_fruit' },
    geometry: { ...base.geometry!, site: rect(0, 0, w, h), protected: protectedRects.map((r) => rect(...r)) } };
}

describe('lot tree layout', () => {
  it('places a centred square grid half a spacing from the edges', () => {
    // 30 × 20 m at 10 m: x 5, 15, 25 (3) · y 5, 15 (2) → 6 trees
    const layout = lotLayout(lot(30, 20), 10)!;
    expect(layout.trees).toHaveLength(6);
    expect(Math.min(...layout.trees.map((t) => t[0]))).toBeCloseTo(5, 0);
  });

  it('keeps trees out of the areas to keep', () => {
    expect(lotLayout(lot(30, 20, [[10, 0, 20, 20]]), 10)!.trees.map((t) => t.map(Math.round))).toEqual([[5, 5], [25, 5], [5, 15], [25, 15]]);
  });

  it('a small lot fits small trees only, and the plan picks the largest crown that fits', () => {
    const small = lot(13, 13);
    const plane = plants.find((p) => p.id === 'tree_monumental_plane')!;
    const redbud = plants.find((p) => p.id === 'tree_small_flowering')!;
    expect(lotTreeCount(small, plane)).toBe(0);
    expect(lotTreeCount(small, redbud)).toBe(1);
    expect(defaultLotTree(small)!.tree.spacing_m).toBeLessThan(13);
    expect(lotTreeCount({ ...small, mode: 'corridor' }, redbud)).toBeNull();
  });

  it('builds the lot design table from climate and the photo, never from mock photos', () => {
    const a = lot(60, 40);
    const d = lotDesign(a)!;
    expect(d.photo).toBe('none');
    expect(d.rows.find((r) => r.basis === 'climate')!.change).toMatch(/^Gölge ağaçları: \d+ ağaç, /);
    const p = (AnalysisSchema.parse(JSON.parse(JSON.stringify(streetFixture))) as Analysis).photo!;
    expect(lotDesign({ ...a, photo: p })!.photo).toBe('mock');
    if (p.status !== 'ok') throw new Error('fixture');
    const live = lotDesign({ ...a, photo: { ...p, model: 'gemini-2.5-flash', observations: [{ class: 'bare_ground', description: 'Arsanın ortası çıplak toprak.', certainty: 'high' }] } })!;
    expect(live.rows[0]).toMatchObject({ current: 'Arsanın ortası çıplak toprak', change: 'Ağaç dikimine ilk bu yerlerden başlama', basis: 'photo' });
  });
});
