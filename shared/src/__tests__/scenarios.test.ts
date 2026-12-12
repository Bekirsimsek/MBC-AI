import { describe, expect, it } from 'vitest';
import {
  DesignParamsSchema,
  ScenarioSchema,
  allocateShares,
  buildScenarios,
  computeMeasurements,
  filterPlants,
  landUsePlants,
  type Measurement,
  type MeasurementKey,
  type Scenario,
  type ScenarioInput,
} from '../index.js';
import { climate, intervention, plant } from './catalogFactories.js';
import lotFixture from '../../fixtures/lot.analysis.json' with { type: 'json' };
import { AnalysisSchema } from '../index.js';
import { line, rect } from './helpers.js';

const params = DesignParamsSchema.parse({});

const m = (key: MeasurementKey, value: number | null): Measurement => ({
  key,
  value,
  unit: key.endsWith('area') ? 'm2' : 'm',
  method: 'map',
  source: 'test',
  uncertainty: null,
  conflict_with: [],
});

const polygonInput = (candidate: number | null, overrides: Partial<ScenarioInput> = {}): ScenarioInput => ({
  mode: 'polygon',
  goal: 'balanced',
  params,
  measurements: [m('site_area', candidate === null ? null : candidate + 80), m('protected_area', 80), m('candidate_area', candidate)],
  excluded_intervals: [],
  climate: climate(),
  plant_candidates: [],
  interventions: [],
  ...overrides,
});

const corridorInput = (width: number | null, length = 20, overrides: Partial<ScenarioInput> = {}): ScenarioInput => ({
  mode: 'corridor',
  goal: 'ecological',
  params,
  measurements: [m('corridor_length', length), m('effective_length', length), m('candidate_strip_width', width), m('candidate_area', width === null ? null : width * length)],
  excluded_intervals: [],
  climate: climate(),
  plant_candidates: [],
  interventions: [],
  ...overrides,
});

const scenarios = (input: ScenarioInput): Scenario[] => {
  const r = buildScenarios(input);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  for (const s of r.value.scenarios) expect(ScenarioSchema.safeParse(s).success).toBe(true);
  return r.value.scenarios;
};
const byGoal = (list: Scenario[], goal: Scenario['goal']): Scenario => list.find((s) => s.goal === goal)!;
const areas = (s: Scenario): (number | null)[] => s.allocations.map((a) => a.area_m2);

describe('T11 · polygon scenario', () => {
  it('candidate 520 m², balanced → 208 / 130 / 104 / 78, total 520', () => {
    const list = scenarios(polygonInput(520));
    expect(list.map((s) => s.goal)).toEqual(['balanced', 'ecological', 'social']);
    const balanced = byGoal(list, 'balanced');
    expect(balanced.valid).toBe(true);
    expect(balanced.allocations.map((a) => a.intervention_id)).toEqual(['planting', 'permeable_paving', 'seating', 'rain_garden']);
    expect(areas(balanced)).toEqual([208, 130, 104, 78]);
    expect(balanced.metrics.candidate_used_m2).toBe(520);
    expect(balanced.metrics.protected_kept_m2).toBe(80);
    expect(balanced.checks.every((c) => c.passed)).toBe(true);
  });

  it('ecological 55/15/10/20 and social 25/35/35/5 templates', () => {
    const list = scenarios(polygonInput(520));
    expect(areas(byGoal(list, 'ecological'))).toEqual([286, 78, 52, 104]);
    expect(areas(byGoal(list, 'social'))).toEqual([130, 182, 182, 26]);
  });

  it('every scenario carries a site-check condition and a transparent score formula', () => {
    for (const s of scenarios(polygonInput(520))) {
      expect(s.conditions[0]).toMatch(/Uygulamaya hazır değildir/);
      expect(s.score.formula).toMatch(/A_aday/);
      expect(s.assumptions.join(' ')).toMatch(/prototip/);
    }
    // balanced weights 0.25 each: (208 planted + 208 permeable + 130 pedestrian + 104 social) · 0.25 / 520 = 0.3125
    // (walkway counts as permeable and pedestrian, rain garden as water and permeable)
    expect(byGoal(scenarios(polygonInput(520)), 'balanced').score.value).toBe(0.3125);
  });
});

describe('T12 · below minimum area', () => {
  it('candidate 40 m², rain garden min 10 m², share 5 % → rain garden 0, share spread, total 40', () => {
    const input = polygonInput(40, {
      goal: 'social',
      interventions: [intervention({ id: 'rain_garden', category: 'water', min_area_m2: 10 })],
    });
    const social = byGoal(scenarios(input), 'social');
    expect(social.valid).toBe(true);
    const a = areas(social) as number[];
    expect(a[3]).toBe(0);
    expect(a.reduce((x, y) => x + y, 0)).toBe(40);
    expect(a).toEqual([11, 14, 15, 0]);
    expect(allocateShares(40, [25, 35, 35, 5], [null, null, null, 10])).toEqual([11, 14, 15, 0]);
    expect(social.assumptions.join(' ')).toMatch(/Yağmur bahçesi minimum alanın altında/);
  });

  it('allocateShares: repeated rounds, and all-below-minimum gives zeros', () => {
    expect(allocateShares(100, [50, 30, 20], [null, 40, 25])).toEqual([100, 0, 0]);
    expect(allocateShares(5, [50, 50], [10, 10])).toEqual([0, 0]);
  });

  it('when nothing reaches its minimum the scenario is invalid with a reason', () => {
    const tiny = polygonInput(5, {
      interventions: ['planting', 'permeable_paving', 'seating', 'rain_garden'].map((id) =>
        intervention({ id, category: 'planted', min_area_m2: 10 }),
      ),
    });
    for (const s of scenarios(tiny)) {
      expect(s.valid).toBe(false);
      expect(s.invalid_reasons.join(' ')).toMatch(/minimum alanını karşılamıyor/);
    }
  });
});

describe('polygon edge cases', () => {
  it('no candidate area (fully protected) → no valid scenario', () => {
    const r = buildScenarios(polygonInput(0));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.scenarios.every((s) => !s.valid)).toBe(true);
    expect(r.warnings[0]).toMatch(/Geçerli senaryo yok/);
  });

  it('a permission-requiring intervention is left out unless allowed', () => {
    const interventions = [intervention({ id: 'seating', category: 'social', needs_permission: true })];
    const blocked = byGoal(scenarios(polygonInput(520, { interventions })), 'balanced');
    expect(blocked.allocations.find((a) => a.intervention_id === 'seating')!.area_m2).toBe(0);
    expect(blocked.valid).toBe(true);
    const allowed = byGoal(
      scenarios(polygonInput(520, { interventions, params: { ...params, allow_vehicle_conversion: true } })),
      'balanced',
    );
    expect(allowed.allocations.find((a) => a.intervention_id === 'seating')!.area_m2).toBe(104);
    expect(allowed.conditions.join(' ')).toMatch(/izin gerekir/);
  });

  it('catalog counts_as is used for metrics without double counting the area', () => {
    const interventions = [intervention({ id: 'planting', category: 'planted', counts_as: ['permeable'] })];
    const s = byGoal(scenarios(polygonInput(520, { interventions })), 'balanced');
    expect(s.metrics.planted_m2).toBe(208);
    expect(s.metrics.permeable_m2).toBe(208 + 130 + 78);
    expect(s.metrics.candidate_used_m2).toBe(520);
  });
});

describe('corridor scenarios', () => {
  it('T8: strip width 0 → no valid scenario and a "no area" reason', () => {
    const r = buildScenarios(corridorInput(0));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.scenarios.every((s) => !s.valid)).toBe(true);
    expect(r.value.scenarios[0]!.invalid_reasons.join(' ')).toMatch(/bitkilendirme alanı yok/);
  });

  it('T7 example: 20 m × 0.6 m with a fitting groundcover → ecological plants the whole 12 m²', () => {
    const plants = filterPlants([plant({ min_strip_width_m: 0.4 })], climate(), {
      mode: 'corridor', candidate_strip_width_m: 0.6, irrigation: 'no', light: 'sun',
    });
    const list = scenarios(corridorInput(0.6, 20, { plant_candidates: plants }));
    const eco = byGoal(list, 'ecological');
    expect(eco.valid).toBe(true);
    expect(eco.allocations).toEqual([{ intervention_id: 'planting', area_m2: 12, length_m: 20, count: null, plant_id: 'test_plant' }]);
    expect(eco.metrics.planted_m2).toBe(12);

    // Balanced widens the pedestrian path by 0.15 m, social by 0.3 m.
    const bal = byGoal(list, 'balanced');
    expect(bal.valid).toBe(true);
    expect(bal.metrics.pedestrian_m2).toBe(3);
    expect(bal.metrics.planted_m2).toBe(9);
    const social = byGoal(list, 'social');
    expect(social.valid).toBe(true);
    expect(social.allocations[0]).toMatchObject({ intervention_id: 'permeable_paving', area_m2: 6 });
    expect(social.metrics.pedestrian_m2).toBe(6);
    expect(social.metrics.candidate_used_m2).toBeLessThanOrEqual(12);
  });

  it('a tree that fits gets a count from free stretches between obstacles (T9 + T10 logic)', () => {
    const tree = plant({ id: 'tree', type: 'tree', min_strip_width_m: 1.0, spacing_m: 2 });
    const input = corridorInput(1.2, 30, {
      plant_candidates: filterPlants([tree], climate(), { mode: 'corridor', candidate_strip_width_m: 1.2, irrigation: 'no', light: 'sun' }),
      excluded_intervals: [{ start_m: 5, end_m: 8, reason: 'giriş' }, { start_m: 7, end_m: 10, reason: 'direk' }],
      measurements: [m('corridor_length', 30), m('effective_length', 25), m('candidate_strip_width', 1.2), m('candidate_area', 30)],
    });
    const eco = byGoal(scenarios(input), 'ecological');
    expect(eco.valid).toBe(true);
    // free stretches 5 m and 20 m, c 1, s 2 → 2 + 10 = 12 trees
    expect(eco.allocations[0]).toEqual({ intervention_id: 'tree_planting', area_m2: null, length_m: 25, count: 12, plant_id: 'tree' });
    expect(eco.allocations[1]).toMatchObject({ intervention_id: 'planting', area_m2: 30 });
  });

  it('no sourced plant fits → permeable paving as a conditional low-area alternative', () => {
    const eco = byGoal(scenarios(corridorInput(0.6)), 'ecological');
    expect(eco.valid).toBe(true);
    expect(eco.allocations.map((a) => a.intervention_id)).toEqual(['permeable_paving']);
    expect(eco.assumptions.join(' ')).toMatch(/su geçiren zemin önerildi/);
  });

  it('unknown strip width → every scenario invalid', () => {
    expect(scenarios(corridorInput(null)).every((s) => !s.valid)).toBe(true);
  });
});

describe('T17 · no climate', () => {
  it('scenarios are still produced, plants conditional, with a warning', () => {
    const plants = filterPlants([plant()], null, { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'unknown', light: 'unknown' });
    expect(plants[0]!.fit).toBe('conditional');
    const r = buildScenarios(polygonInput(520, { climate: null, plant_candidates: plants }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.scenarios.filter((s) => s.valid)).toHaveLength(3);
    expect(r.warnings.join(' ')).toMatch(/İklim verisi yok/);
    expect(r.value.scenarios[0]!.conditions.join(' ')).toMatch(/Yağış verisi yok/);
  });
});

describe('an invalid scenario is never valid: true', () => {
  it('holds across many polygon and corridor inputs', () => {
    const mins = [null, 5, 20, 60];
    for (const candidate of [null, 0, 0.4, 3, 12, 40, 99.6, 520, 4999]) {
      for (const min of mins) {
        const interventions = ['planting', 'permeable_paving', 'seating', 'rain_garden'].map((id) =>
          intervention({ id, category: 'planted', min_area_m2: min, min_width_m: min === null ? null : min / 50 }),
        );
        for (const s of [...scenarios(polygonInput(candidate, { interventions })), ...scenarios(corridorInput(candidate === null ? null : candidate / 50, 50, { interventions }))]) {
          const anyFailed = s.checks.some((c) => !c.passed) || s.invalid_reasons.length > 0;
          if (anyFailed) expect(s.valid).toBe(false);
          if (s.valid) expect(s.metrics.candidate_used_m2).toBeLessThanOrEqual((candidate ?? 0) + 1);
        }
      }
    }
  });
});

describe('end to end with the geometry engine', () => {
  it('drawn corridor → measurements → plants → scenarios', () => {
    const geometry = { site: line([0, 0], [20, 0]), sections: [line([5, 0], [5, 2.6])], protected: [], excluded_intervals: [] };
    const measured = computeMeasurements(geometry, 'corridor', params, []);
    expect(measured.ok).toBe(true);
    if (!measured.ok) return;
    const w = measured.value.measurements.find((x) => x.key === 'candidate_strip_width')!.value;
    const plants = filterPlants([plant()], climate(), { mode: 'corridor', candidate_strip_width_m: w, irrigation: 'no', light: 'sun' });
    const list = scenarios(corridorInput(null, 20, { measurements: measured.value.measurements, plant_candidates: plants }));
    expect(byGoal(list, 'ecological').valid).toBe(true);
    expect(byGoal(list, 'ecological').metrics.planted_m2).toBeCloseTo(12, 0);
  });
});

describe('lot fixture agrees with the engine', () => {
  it('balanced and ecological allocations, metrics and scores match', () => {
    const lot = AnalysisSchema.parse(lotFixture);
    const list = scenarios({
      mode: 'polygon', goal: 'balanced', params: lot.params, measurements: lot.measurements, excluded_intervals: [],
      climate: lot.climate, plant_candidates: lot.plant_candidates, interventions: [],
    });
    for (const expected of lot.scenarios) {
      const actual = byGoal(list, expected.goal);
      expect(actual.valid).toBe(expected.valid);
      expect(actual.allocations).toEqual(expected.allocations);
      expect(actual.metrics).toEqual(expected.metrics);
      expect(actual.score.value).toBe(expected.score.value);
    }
  });
});

describe('hard constraint checks are computed, not assumed', () => {
  const check = (s: Scenario, name: RegExp) => s.checks.find((c) => name.test(c.name))!;

  it('polygon: candidate + protected larger than the site fails the protected-area check', () => {
    const input = polygonInput(520, {
      measurements: [m('site_area', 560), m('protected_area', 80), m('candidate_area', 520)],
    });
    const s = byGoal(scenarios(input), 'balanced');
    expect(check(s, /Korunan alan/).passed).toBe(false);
    expect(s.valid).toBe(false);
  });

  it('polygon: consistent site, protected and candidate areas pass', () => {
    const s = byGoal(scenarios(polygonInput(520)), 'balanced');
    expect(check(s, /Korunan alan/).passed).toBe(true);
    expect(check(s, /iki kez/).passed).toBe(true);
  });

  it('corridor: a strip that eats into the pedestrian clearance fails', () => {
    // Sidewalk 2.0 m, but a (field) strip of 0.6 m + 1.8 m pedestrian + 0.2 m buffer needs 2.6 m.
    const input = corridorInput(0.6, 20, {
      measurements: [m('corridor_length', 20), m('effective_length', 20), m('sidewalk_width_min', 2), m('candidate_strip_width', 0.6)],
    });
    for (const s of scenarios(input)) {
      expect(check(s, /Yaya geçişi/).passed).toBe(false);
      expect(s.valid).toBe(false);
    }
  });

  it('corridor: T7 widths (2.6 = 1.8 + 0.2 + 0.6) pass the pedestrian check', () => {
    const input = corridorInput(0.6, 20, {
      measurements: [m('corridor_length', 20), m('effective_length', 20), m('sidewalk_width_min', 2.6), m('candidate_strip_width', 0.6)],
    });
    for (const s of scenarios(input)) expect(check(s, /Yaya geçişi/).passed).toBe(true);
  });
});

describe('end-to-end review fixes', () => {
  it('narrow corridor: an unsourced-width groundcover is chosen as a labelled, conditional candidate (never a tree)', () => {
    const records = [
      plant({ id: 'tree', type: 'tree', min_strip_width_m: 1, spacing_m: 7.62 }),
      plant({ id: 'shrub', type: 'shrub', min_strip_width_m: null, mature_width_m: 3 }),
      plant({ id: 'gc', type: 'groundcover', min_strip_width_m: null, mature_width_m: 0.6 }),
    ];
    const candidates = filterPlants(records, climate(), { mode: 'corridor', candidate_strip_width_m: 0.6, irrigation: 'unknown', light: 'unknown' });
    expect(candidates.find((c) => c.id === 'tree')!.fit).toBe('excluded');
    const list = scenarios(corridorInput(0.6, 20, { plant_candidates: candidates }));
    const eco = byGoal(list, 'ecological');
    const planting = eco.allocations.find((a) => a.intervention_id === 'planting')!;
    expect(planting.area_m2).toBe(12);
    expect(eco.metrics.planted_m2).toBeGreaterThan(0);
    expect(eco.allocations.some((a) => a.intervention_id === 'tree_planting')).toBe(false);
    expect(eco.assumptions.join(' ')).toMatch(/Test bitkisi \(ne kadar genişlik istediği kaynakta yok/);
    expect(eco.conditions.join(' ')).toMatch(/doğrulanmadı/);
    expect(eco.conditions.join(' ')).toMatch(/uygunluğu tam doğrulanamadı/);
  });

  it('narrow corridor: a plant with a sourced width that fits is still preferred over an unverified one', () => {
    const records = [
      plant({ id: 'gc_unverified', name_tr: 'Doğrulanmamış', type: 'groundcover', min_strip_width_m: null }),
      plant({ id: 'gc_verified', name_tr: 'Doğrulanmış', type: 'groundcover', min_strip_width_m: 0.4 }),
    ];
    const candidates = filterPlants(records, climate(), { mode: 'corridor', candidate_strip_width_m: 0.6, irrigation: 'unknown', light: 'unknown' });
    const eco = byGoal(scenarios(corridorInput(0.6, 20, { plant_candidates: candidates })), 'ecological');
    expect(eco.assumptions.join(' ')).toMatch(/Bitki: Doğrulanmış \(en az 0,4 m/);
  });

  it('a field value that conflicts with the drawing is a Turkish condition, not a blocker (field wins by priority)', () => {
    const geometry = { site: rect(0, 0, 26, 20), sections: [], protected: [], excluded_intervals: [] };
    const measured = computeMeasurements(geometry, 'polygon', params, [{ key: 'site_area', value: 700, unit: 'm2', note: null }]);
    if (!measured.ok) throw new Error('measurements failed');
    const site = measured.value.measurements.find((x) => x.key === 'site_area')!;
    expect(site.value).toBe(700);
    expect(site.conflict_with).toEqual(['map']);
    expect(measured.warnings.join(' ')).toMatch(/Saha alanı: saha ölçüsü ile harita çizimi %15'ten fazla farklı/);
    for (const s of scenarios({ ...polygonInput(null), measurements: measured.value.measurements })) {
      expect(s.valid).toBe(true);
      expect(s.checks.some((c) => /çelişmez/.test(c.name))).toBe(false);
      expect(s.conditions.join(' ')).toMatch(/Ölçüm çelişkisi — Saha alanı: saha ölçüsü ile harita çizimi/);
      expect(s.conditions.join(' ')).not.toMatch(/site_area|field|\bmap\b/);
    }
  });

  it('a field area more than 2× the drawing is refused as a likely input error (Turkish message)', () => {
    const geometry = { site: rect(0, 0, 26, 20), sections: [], protected: [], excluded_intervals: [] };
    const r = computeMeasurements(geometry, 'polygon', params, [{ key: 'site_area', value: 5000, unit: 'm2', note: null }]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]!.code).toBe('FIELD_GROSS_MISMATCH');
      expect(r.errors[0]!.message_tr).toMatch(/Saha alanı.*2 katından fazla farklı/);
    }
  });

  it('agreeing sources add no conflict condition', () => {
    for (const s of scenarios(polygonInput(520))) expect(s.conditions.join(' ')).not.toMatch(/Ölçüm çelişkisi/);
  });

  it('shade site: every plant excluded → no planting area, share redistributed, honest condition text', () => {
    const records = [plant({ id: 'a', light: ['sun'] }), plant({ id: 'b', light: ['sun', 'part'] })];
    const candidates = filterPlants(records, climate(), { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'unknown', light: 'shade' });
    expect(candidates.every((c) => c.fit === 'excluded')).toBe(true);
    const list = scenarios(polygonInput(520, { plant_candidates: candidates }));
    for (const s of list) {
      const planting = s.allocations.find((a) => a.intervention_id === 'planting')!;
      expect(planting.area_m2).toBe(0);
      expect(s.metrics.candidate_used_m2).toBe(520);
      expect(s.assumptions.join(' ')).toMatch(/tüm bitkiler elendi; bitkili alan 0'a çekildi/);
      expect(s.conditions.join(' ')).not.toMatch(/katalog tamamlanınca/);
      // No wet-tolerant plant is left either, so the rain garden is dropped too.
      expect(s.allocations.find((a) => a.intervention_id === 'rain_garden')!.area_m2).toBe(0);
    }
    // Balanced 40/25/20/15 without green and rain garden → 25/20 of 520 = 289 / 231.
    expect(areas(byGoal(list, 'balanced'))).toEqual([0, 289, 231, 0]);
  });

  it('rain garden needs a non-excluded wet-tolerant plant (water_need high); otherwise its share is redistributed', () => {
    const records = [plant({ id: 'dry', water_need: 'low' }), plant({ id: 'wet', water_need: 'high' })];
    const dry = climate({ aridity_index: 0.3 });
    const noIrrigation = filterPlants(records, dry, { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'no', light: 'unknown' });
    expect(noIrrigation.find((p) => p.id === 'wet')!.fit).toBe('excluded');
    const blocked = byGoal(scenarios(polygonInput(520, { plant_candidates: noIrrigation })), 'balanced');
    expect(blocked.allocations.find((a) => a.intervention_id === 'rain_garden')!.area_m2).toBe(0);
    expect(blocked.allocations.find((a) => a.intervention_id === 'planting')!.area_m2).toBeGreaterThan(0);
    expect(blocked.assumptions.join(' ')).toMatch(/Islak zemine dayanıklı/);
    expect(blocked.metrics.candidate_used_m2).toBe(520);
    const irrigated = filterPlants(records, dry, { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'yes', light: 'unknown' });
    const kept = byGoal(scenarios(polygonInput(520, { plant_candidates: irrigated })), 'balanced');
    expect(kept.allocations.find((a) => a.intervention_id === 'rain_garden')!.area_m2).toBe(78);
  });

  it('null catalog minimum area uses the labelled prototype minimum: no tiny slices on a small lot', () => {
    const list = scenarios(polygonInput(30));
    for (const s of list) {
      for (const a of s.allocations) expect(a.area_m2 === 0 || (a.area_m2 ?? 0) >= 5).toBe(true);
      expect(s.metrics.candidate_used_m2).toBe(30);
      expect(s.assumptions.join(' ')).toMatch(/prototip parametresi olarak 5 m² kullanıldı/);
    }
    // Social 25/35/35/5: the 1.5 m² rain garden slice drops and is redistributed.
    expect(byGoal(list, 'social').allocations.find((a) => a.intervention_id === 'rain_garden')!.area_m2).toBe(0);
  });

  it('user-facing check texts use Turkish intervention names, never raw ids', () => {
    const interventions = [
      { id: 'planting', category: 'planted' as const, name_tr: 'Bitkilendirme', min_area_m2: 500 },
    ].map((x) => intervention(x));
    const s = byGoal(scenarios(polygonInput(520, { interventions })), 'balanced');
    const text = [...s.checks.map((c) => c.detail), ...s.invalid_reasons, ...s.assumptions].join(' ');
    expect(text).not.toMatch(/\b(planting|permeable_paving|rain_garden|seating)\b/);
  });

  it('missing catalog keeps the template and says the catalog was not loaded', () => {
    const balanced = byGoal(scenarios(polygonInput(520)), 'balanced');
    expect(areas(balanced)).toEqual([208, 130, 104, 78]);
    expect(balanced.conditions.join(' ')).toMatch(/Bitki kataloğu yüklenemedi/);
  });
});

describe('lot with a chosen land use (trees or agriculture)', () => {
  const tree = (fit: 'suitable' | 'conditional' | 'excluded') => ({ ...plant({ id: `tree_${fit}`, type: 'tree' }), fit, reasons: [], count: null });
  const shrub = { ...plant({ id: 'shrub_x', type: 'shrub' }), fit: 'suitable' as const, reasons: [], count: null };
  const withUse = (land_use: 'trees' | 'agriculture', tree_kind: 'fruit' | 'non_fruit' | null, overrides: Partial<ScenarioInput> = {}) =>
    polygonInput(500, { params: { ...params, land_use, tree_kind }, ...overrides });

  it('gives one tree planting scenario over the whole candidate area, with no sidewalk or seating', () => {
    const list = scenarios(withUse('trees', 'non_fruit', { plant_candidates: [tree('suitable')] }));
    expect(list).toHaveLength(1);
    const [s] = list;
    expect(s!.id).toBe('polygon-trees');
    expect(s!.valid).toBe(true);
    expect(s!.allocations).toEqual([{ intervention_id: 'tree_planting', area_m2: 500, length_m: null, count: null }]);
    expect(s!.allocations.some((a) => ['permeable_paving', 'seating', 'accessible_walkway'].includes(a.intervention_id))).toBe(false);
  });

  it('flags the missing fruit tree catalog instead of inventing species', () => {
    const [s] = scenarios(withUse('trees', 'fruit', { plant_candidates: [tree('suitable')] }));
    expect(s!.valid).toBe(true);
    expect(s!.conditions.join(' ')).toContain('Katalogda kaynaklı meyve ağacı kaydı yok');
    expect(s!.allocations[0]!.count).toBeNull();
  });

  it('is invalid when every catalog tree is excluded, but ignores excluded shrubs', () => {
    const [bad] = scenarios(withUse('trees', 'non_fruit', { plant_candidates: [tree('excluded'), shrub] }));
    expect(bad!.valid).toBe(false);
    expect(bad!.invalid_reasons.join(' ')).toContain('katalog ağaçlarının hepsi elendi');
    const [ok] = scenarios(withUse('trees', 'non_fruit', { plant_candidates: [tree('conditional'), { ...shrub, fit: 'excluded' }] }));
    expect(ok!.valid).toBe(true);
  });

  it('gives one agriculture scenario and says crops are not in the catalog', () => {
    const r = buildScenarios(withUse('agriculture', null, { interventions: [intervention({ id: 'urban_agriculture', category: 'planted' })] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [s] = r.value.scenarios;
    expect(r.value.scenarios).toHaveLength(1);
    expect(s!.allocations[0]).toMatchObject({ intervention_id: 'urban_agriculture', area_m2: 500 });
    expect(s!.conditions.join(' ')).toContain('Katalogda kaynaklı ürün');
    expect(r.warnings.join(' ')).not.toContain('en az iki');
  });

  it('is invalid when the candidate area is below the minimum', () => {
    const [s] = scenarios(polygonInput(3, { params: { ...params, land_use: 'agriculture', tree_kind: null } }));
    expect(s!.valid).toBe(false);
  });

  it('uses only fruit trees for a fruit lot and only vegetables for agriculture', () => {
    const fruitTree = { ...tree('suitable'), id: 'fruit', edible: 'yes' as const };
    const veg = { ...plant({ id: 'veg', type: 'vegetable', edible: 'yes' }), fit: 'excluded' as const, reasons: [], count: null };
    const [f] = scenarios(withUse('trees', 'fruit', { plant_candidates: [tree('excluded'), fruitTree, veg] }));
    expect(f!.valid).toBe(true);
    expect(f!.conditions.join(' ')).not.toContain('meyve ağacı kaydı yok');
    const [a] = scenarios(withUse('agriculture', null, { plant_candidates: [tree('suitable'), veg] }));
    expect(a!.valid).toBe(false);
    expect(a!.invalid_reasons.join(' ')).toContain('ürün gruplarının hepsi elendi');
  });

  it('offers only greenhouse crops for a greenhouse and every vegetable for open fields', () => {
    const glass = { ...plant({ id: 'glass', type: 'vegetable', edible: 'yes', greenhouse: 'yes' }), fit: 'suitable' as const, reasons: [], count: null };
    const field = { ...plant({ id: 'field', type: 'vegetable', edible: 'yes' }), fit: 'suitable' as const, reasons: [], count: null };
    expect(landUsePlants('agriculture', null, [glass, field], 'greenhouse').map((p) => p.id)).toEqual(['glass']);
    expect(landUsePlants('agriculture', null, [glass, field], 'open_field').map((p) => p.id)).toEqual(['glass', 'field']);
    const [s] = scenarios(polygonInput(500, { params: { ...params, land_use: 'agriculture', tree_kind: null, farming: 'greenhouse' }, plant_candidates: [glass, field] }));
    expect(s!.valid).toBe(true);
    expect(s!.conditions.join(' ')).toContain('Sera:');
  });

  it('never puts a fruit tree or a vegetable in a corridor', () => {
    const fruitTree = { ...tree('suitable'), id: 'fruit', edible: 'yes' as const, min_strip_width_m: 0.5, spacing_m: 5 };
    const veg = { ...plant({ id: 'veg', type: 'vegetable', edible: 'yes', min_strip_width_m: null }), fit: 'suitable' as const, reasons: [], count: null };
    const list = scenarios(corridorInput(1, 20, { plant_candidates: [fruitTree, veg] }));
    for (const s of list) expect(s.allocations.some((a) => a.intervention_id === 'tree_planting')).toBe(false);
    for (const s of list) expect(s.assumptions.join(' ')).not.toContain('Test bitkisi');
  });

  it('ignores the land use in corridor mode', () => {
    const list = scenarios(corridorInput(1, 20, { params: { ...params, land_use: 'trees', tree_kind: 'fruit' } }));
    expect(list).toHaveLength(3);
  });
});

describe('photo observations and climate drive the corridor engine', () => {
  const facts = (o: Partial<NonNullable<ScenarioInput['photo_facts']>> = {}): NonNullable<ScenarioInput['photo_facts']> => ({
    model: 'gemini-2.5-flash', blocking_obstacles: [], existing_trees: [], vegetation: [], bare_ground: [], impervious: [], recommended: [], ...o,
  });
  const treeInput = (overrides: Partial<ScenarioInput> = {}) => {
    const tree = plant({ id: 'tree', type: 'tree', min_strip_width_m: 1.0, spacing_m: 5 });
    return corridorInput(1.2, 20, {
      plant_candidates: filterPlants([tree], climate(), { mode: 'corridor', candidate_strip_width_m: 1.2, irrigation: 'no', light: 'sun' }),
      ...overrides,
    });
  };

  it('without photo facts the balanced strip is fully planted and has no evidence links', () => {
    const bal = byGoal(scenarios(treeInput()), 'balanced');
    expect(bal.allocations.map((a) => a.intervention_id)).toEqual(['tree_planting', 'planting']);
    expect(bal.evidence_links).toBeUndefined();
  });

  it('sealed ground in the photo turns the balanced strip into tree pits with permeable paving between', () => {
    const bal = byGoal(scenarios(treeInput({ photo_facts: facts({ impervious: ['Kaldırım tamamen beton'] }) })), 'balanced');
    // strip 1.2 − 0.15 = 1.05 m; 20 m, end clearance 1 m, spacing 5 m → 4 trees → 4 m of pits
    const tree = bal.allocations.find((a) => a.intervention_id === 'tree_planting')!;
    expect(tree.count).toBe(4);
    expect(bal.allocations.find((a) => a.intervention_id === 'planting')).toMatchObject({ area_m2: 4.2, length_m: 4 });
    expect(bal.allocations.find((a) => a.intervention_id === 'permeable_paving')).toMatchObject({ area_m2: 16.8, length_m: 16 });
    expect(bal.valid).toBe(true);
    expect(bal.evidence_links?.[0]).toMatchObject({ basis: 'photo', observation: 'Geçirimsiz zemin: Kaldırım tamamen beton' });
    // Ecological keeps the whole strip planted.
    const eco = byGoal(scenarios(treeInput({ photo_facts: facts({ impervious: ['beton'] }) })), 'ecological');
    expect(eco.allocations.some((a) => a.intervention_id === 'permeable_paving')).toBe(false);
  });

  it('blocking obstacles and unmarked existing trees become conditions and links', () => {
    const list = scenarios(treeInput({ photo_facts: facts({ blocking_obstacles: ['Kaldırıma park etmiş araç'], existing_trees: ['Genç çınar'] }) }));
    const eco = byGoal(list, 'ecological');
    expect(eco.conditions.some((c) => c.includes('Kaldırıma park etmiş araç'))).toBe(true);
    expect(eco.conditions.some((c) => c.includes('mevcut ağaç var'))).toBe(true);
    expect(eco.evidence_links?.map((l) => l.observation)).toEqual(['Mevcut ağaç: Genç çınar', 'Yaya engeli: Kaldırıma park etmiş araç']);
    expect(eco.valid).toBe(true);
  });

  it('in a dry climate the water-saving plant wins among plants that fit', () => {
    const thirsty = plant({ id: 'thirsty', type: 'shrub', min_strip_width_m: 0.6, water_need: 'medium', spacing_m: 1 });
    const frugal = plant({ id: 'frugal', type: 'shrub', min_strip_width_m: 0.4, water_need: 'low', spacing_m: 1 });
    const dry = climate({ aridity_index: 0.3 });
    const pool = filterPlants([thirsty, frugal], dry, { mode: 'corridor', candidate_strip_width_m: 1, irrigation: 'no', light: 'sun' });
    const eco = byGoal(scenarios(corridorInput(1, 20, { climate: dry, plant_candidates: pool })), 'ecological');
    expect(eco.allocations[0]!.plant_id).toBe('frugal');
    expect(eco.evidence_links?.[0]?.basis).toBe('climate');
    const wet = byGoal(scenarios(corridorInput(1, 20, { plant_candidates: pool })), 'ecological');
    expect(wet.allocations[0]!.plant_id).toBe('thirsty');
  });
});
