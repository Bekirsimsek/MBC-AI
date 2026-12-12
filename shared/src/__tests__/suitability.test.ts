import { describe, expect, it } from 'vitest';
import { siteSuitability, type Measurement, type PlantCandidate } from '../index.js';
import { climate, plant } from './catalogFactories.js';

const m = (key: Measurement['key'], value: number | null): Measurement => ({ key, value, unit: 'm2', method: 'map', source: 't', uncertainty: null, conflict_with: [] });
const areas = (site: number | null, candidate: number | null) => [m('site_area', site), m('candidate_area', candidate)];
const cand = (overrides: Partial<PlantCandidate>): PlantCandidate => ({ ...plant(overrides), fit: 'suitable', reasons: [], count: null, ...overrides });

describe('site suitability gate', () => {
  it('cannot decide before a drawing', () => {
    expect(siteSuitability(areas(null, null), null, []).suitable).toBeNull();
  });
  it('is not suitable when nothing is left or the lot is tiny, and says why', () => {
    expect(siteSuitability(areas(100, 0), null, []).reasons[0]).toContain('kalmıyor');
    const tiny = siteSuitability(areas(3, 3), null, []);
    expect(tiny.suitable).toBe(false);
    expect(tiny.reasons[0]).toContain('3 m²');
  });
  it('is suitable with area and no climate yet', () => {
    const r = siteSuitability(areas(600, 520), null, [cand({ type: 'tree' })]);
    expect(r.suitable).toBe(true);
    expect(r.reasons.join(' ')).toContain('520 m²');
    expect(r.reasons.join(' ')).toContain('80 m²');
  });
  it('blocks the options the climate rules out and keeps the greenhouse open', () => {
    const plants = [
      cand({ id: 't', type: 'tree', fit: 'excluded' }),
      cand({ id: 'f', type: 'tree', edible: 'yes', fit: 'excluded' }),
      cand({ id: 'v', type: 'vegetable', edible: 'yes', greenhouse: 'yes', fit: 'excluded' }),
    ];
    const r = siteSuitability(areas(600, 600), climate(), plants);
    expect(r.suitable).toBe(true);
    expect(Object.keys(r.blocked).sort()).toEqual(['agriculture_open_field', 'trees_fruit', 'trees_non_fruit']);
  });
  it('is not suitable when the climate rules out every option', () => {
    const plants = [cand({ id: 't', type: 'tree', fit: 'excluded' }), cand({ id: 'v', type: 'vegetable', fit: 'excluded' })];
    const r = siteSuitability(areas(600, 600), climate(), plants);
    expect(r.suitable).toBe(false);
    expect(r.reasons[0]).toContain('hiçbiri uymuyor');
  });
});
