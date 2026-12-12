import { describe, expect, it } from 'vitest';
import catalog from '../../../server/data/catalog/plants.json' with { type: 'json' };
import { PlantRecordSchema, treeFacts } from '../index.js';

const plants = PlantRecordSchema.array().parse(catalog);
const byId = (id: string) => plants.find((p) => p.id === id)!;

describe('tree planting facts', () => {
  it('gives spacing, sapling height and yearly growth with a source for each', () => {
    const facts = treeFacts(byId('tree_large_linden'))!;
    expect(facts.map((f) => [f.label, f.value])).toEqual([
      ['Dikim aralığı', '13,72 m arayla'], ['Fidan boyu (dikimde)', '2,44–3,05 m'], ['Boy uzaması', 'yılda 0,3–0,61 m'],
    ]);
    for (const f of facts) expect(f.source_url).toMatch(/^https:\/\//);
  });

  it('leaves a value out when there is no source, and has nothing for non-trees', () => {
    const plane = treeFacts(byId('tree_monumental_plane'))!;
    expect(plane.find((f) => f.label === 'Boy uzaması')).toEqual({ label: 'Boy uzaması', value: null, note: null, source_url: null });
    expect(treeFacts(byId('tree_fruit_walnut'))!.find((f) => f.label === 'Fidan boyu (dikimde)')!.value).toBeNull();
    expect(treeFacts(plants.find((p) => p.type !== 'tree')!)).toBeNull();
  });
});
