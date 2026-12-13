import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/street.analysis.json' with { type: 'json' };
import lot from '../../fixtures/lot.analysis.json' with { type: 'json' };
import plantsJson from '../../../server/data/catalog/plants.json' with { type: 'json' };
import interventionsJson from '../../../server/data/catalog/interventions.json' with { type: 'json' };
import {
  AnalysisSchema, ScenarioSchema, buildScenarios, compareAlternatives, filterPlants, freeSegments, photoFacts, plantingCount, plantingPositions,
  streetDesign, streetPlan, validateCatalog, wideningOption, filterPlantsImpl, recommendedScenario, designDecisions, type Analysis,
} from '../index.js';
import { climate } from './catalogFactories.js';

const catalog = validateCatalog(plantsJson, interventionsJson);
if (!catalog.ok) throw new Error('catalog');
const { plants, interventions } = catalog.value;

const livePhoto = (a: Analysis): Analysis['photo'] => {
  const p = a.photo!;
  if (p.status !== 'ok') throw new Error('fixture photo');
  return { ...p, model: 'gemini-2.5-flash',
    observations: [
      { class: 'tree', description: 'Sol tarafta parktaki ağaçlar.', certainty: 'high' },
      { class: 'bare_ground', description: 'Sağ tarafta çıplak toprak.', certainty: 'medium' },
      { class: 'asphalt_concrete', description: 'Asfalt ve beton yüzeyler.', certainty: 'high' },
    ],
    obstacles: [{ type: 'araç', description: 'Kaldırıma park etmiş araç', blocks_pedestrians: 'yes' },
      { type: 'direk', description: 'Yanlış görülen direk', blocks_pedestrians: 'yes' }],
    user_corrections: { ...p.user_corrections, obstacles_removed: ['Yanlış görülen direk'] },
    recommended_interventions: [{ intervention_id: 'shade_structure', rationale: 'Durakta gölge yok.', conditions: [] }],
    candidate_zones: [], sustainability_issues: [] };
};

/** The street fixture with a 3,5 m sidewalk, climate, catalog plants and scenarios built by the engine. */
function street(opts: { photo?: boolean; dry?: boolean } = {}): Analysis {
  const base = AnalysisSchema.parse(JSON.parse(JSON.stringify(fixture))) as Analysis;
  const clim = climate({ hot_days_over_30_per_year: 144, aridity_index: opts.dry ? 0.3 : 0.7, summer_precip_mm: 25 });
  const measurements = base.measurements.map((m) =>
    m.key === 'sidewalk_width_min' || m.key === 'sidewalk_width_max' ? { ...m, value: 3.5 }
      : m.key === 'candidate_strip_width' ? { ...m, value: 1.5 } : m.key === 'candidate_area' ? { ...m, value: 30 } : m);
  const photo = opts.photo ? livePhoto(base) : base.photo;
  const plant_candidates = filterPlants(plants, clim, { mode: 'corridor', candidate_strip_width_m: 1.5, irrigation: 'no', light: 'sun' });
  const run = buildScenarios({ mode: 'corridor', goal: 'balanced', params: base.params, measurements, excluded_intervals: [], climate: clim,
    plant_candidates, interventions, photo_facts: photoFacts(photo) });
  if (!run.ok) throw new Error('scenarios');
  return { ...base, climate: clim, measurements, photo, plant_candidates, scenarios: run.value.scenarios };
}

describe('photo facts', () => {
  it('ignores mock results and drops obstacles the user marked as wrong', () => {
    const a = street();
    expect(photoFacts(a.photo)).toBeNull();
    const f = photoFacts(street({ photo: true }).photo)!;
    expect(f.blocking_obstacles).toEqual(['Kaldırıma park etmiş araç']);
    expect(f.existing_trees).toEqual(['Sol tarafta parktaki ağaçlar.']);
    expect(f.impervious).toEqual(['Asfalt ve beton yüzeyler.']);
    expect(f.recommended).toEqual(['shade_structure']);
  });
});

describe('street design table', () => {
  it('maps each observation and climate fact to a change and a purpose, with numbers from the engine', () => {
    const a = street({ photo: true, dry: true });
    const d = streetDesign(a)!;
    expect(d.photo).toBe('live');
    const by = (current: string) => d.rows.find((r) => r.current.startsWith(current))!;
    expect(by('Sol tarafta parktaki ağaçlar')).toMatchObject({ purpose: 'Biyoçeşitlilik ve mevcut gölgenin korunması', basis: 'photo' });
    expect(by('Sağ tarafta çıplak toprak')).toMatchObject({ purpose: 'Yeşil alan artışı' });
    // Balanced + sealed ground: tree pits (3 × 1 m × 1,35 m) and permeable paving between them (17 m × 1,35 m).
    expect(by('Asfalt ve beton yüzeyler').change).toBe('Uygun noktalarda su geçiren kaplama: yaklaşık 23 m²; dengeli seçenek');
    expect(by('Yürüyüşü kapatan engel: Kaldırıma park etmiş araç').purpose).toBe('Erişilebilirlik ve yaya güvenliği');
    expect(by('Yılda ortalama 144 gün')).toMatchObject({ change: 'Gölge ağaçları: 3 ağaç, küçük taçlı çiçekli ağaç (erguvan); dengeli seçenek', basis: 'climate' });
    expect(by('Kurak iklim')).toMatchObject({ change: 'Kuraklığa dayanıklı (su ihtiyacı düşük) bitkiler ve damla sulama', purpose: 'Su tasarrufu' });
    expect(by('Durakta gölge yok')).toMatchObject({ change: 'Gölgelik (ölçüsü için kaynaklı veri yok)' });
    expect(d.rows.some((r) => r.current.includes('Yanlış görülen direk'))).toBe(false);
  });

  it('without a live photo uses only climate, map and regulation rows; a lot gets no table', () => {
    const d = streetDesign(street())!;
    expect(d.photo).toBe('mock');
    expect(d.rows.every((r) => r.basis !== 'photo')).toBe(true);
    expect(d.rows.map((r) => r.basis)).toContain('climate');
    expect(streetDesign(AnalysisSchema.parse(lot) as Analysis)).toBeNull();
  });

  it('engine scenarios carry the evidence links and still pass the schema', () => {
    const bal = street({ photo: true }).scenarios.find((s) => s.goal === 'balanced')!;
    expect(ScenarioSchema.safeParse(bal).success).toBe(true);
    expect(bal.evidence_links?.map((l) => l.observation.split(':')[0])).toEqual(['Geçirimsiz zemin', 'Mevcut ağaç', 'Çıplak toprak', 'Yaya engeli']);
  });
});

describe('alternative comparison', () => {
  it('compares six criteria and names the most balanced alternative without claiming an optimum', () => {
    const c = compareAlternatives(street({ photo: true }))!;
    expect(c.criteria.map((x) => x.label)).toEqual(['Yeşil alan kazanımı', 'Gölgelendirme potansiyeli', 'Su tüketimi', 'Yaya erişilebilirliği', 'Yağmur suyu yönetimi', 'Uygulanabilirlik ve bakım']);
    const eco = c.alternatives.find((a) => a.scenario_id === 'corridor-ecological')!;
    const social = c.alternatives.find((a) => a.scenario_id === 'corridor-social')!;
    expect(eco.cells.green.rank).toBe('best');
    expect(social.cells.green).toMatchObject({ value: 0, rank: 'worst' });
    expect(social.cells.pedestrian).toMatchObject({ display: '2,1 m', rank: 'best' });
    expect(social.cells.water.display).toBe('Sulama gerekmez');
    expect(eco.cells.water).toMatchObject({ display: 'Orta ihtiyaç, 30 m² bitki', rank: 'worst' });
    expect(c.recommended).toBe('corridor-balanced');
    expect(c.recommendation).toContain('En dengeli seçenek: Dengeli.');
    expect(c.recommendation).toContain('optimum');
    expect(c.missing.some((m) => m.includes('TODO(kaynak)'))).toBe(true);
  });

  it('needs at least two alternatives', () => {
    expect(compareAlternatives({ ...street(), scenarios: street().scenarios.slice(0, 1) })).toBeNull();
  });
});

describe('schematic street plan', () => {
  it('places trees where the engine counted them and draws the bands from building to road', () => {
    const a = street({ photo: true });
    const plan = streetPlan(a)!;
    expect(plan.bands.map((b) => b.kind)).toEqual(['property', 'walk', 'strip', 'road']);
    expect(plan.fill).toBe('pits_paving');
    const tree = a.scenarios.find((s) => s.goal === 'balanced')!.allocations.find((x) => x.intervention_id === 'tree_planting')!;
    expect(plan.trees_m).toHaveLength(tree.count!);
    expect(plan.trees_m[0]).toBe(1);
  });

  it('positions match the planting count, obstacles included', () => {
    const ex = [{ start_m: 5, end_m: 8, reason: 'giriş' }];
    const pos = plantingPositions(30, ex, 1, 2)!;
    expect(pos.length).toBe(plantingCount(freeSegments(30, ex), 1, 2));
    expect(pos.every((p) => p < 5 || p > 8)).toBe(true);
    expect(plantingPositions(30, [], 1, null)).toBeNull();
  });

  it('shows a regulation-renewed sidewalk when today\'s sidewalk is unknown, nothing for a lot', () => {
    const a = street();
    const unknown: Analysis = { ...a, scenarios: [], measurements: a.measurements.map((m) => (m.key.startsWith('sidewalk_width') || m.key === 'candidate_strip_width' ? { ...m, value: null } : m)) };
    const plan = streetPlan(unknown)!;
    expect(plan.basis).toContain('yenilenmiş');
    expect(plan.bands.find((b) => b.kind === 'strip')!.width_m).toBe(1);
    expect(streetPlan(AnalysisSchema.parse(lot) as Analysis)).toBeNull();
  });
});

describe('a sidewalk too narrow to plant', () => {
  it('offers no numbers for today\'s sidewalk, and proposes a widening with its tree count and plan', () => {
    const a = street({ photo: true });
    const narrow: Analysis = { ...a, measurements: [...a.measurements.map((m) => (m.key.startsWith('sidewalk_width') ? { ...m, value: 1.6 } : m)),
      { key: 'road_width', value: 12, unit: 'm', method: 'map', source: 'test', uncertainty: null, conflict_with: [] }] };
    const d = streetDesign(narrow)!;
    expect(d.scenario).toBeNull();
    expect(d.rows.find((r) => r.current.startsWith('Sağ tarafta çıplak toprak'))!.change).toContain('Kaldırım genişletildiğinde');
    // residential: 0,25 + 1,5 + 1 m tree strip = 2,75 m; 20 m street, erguvan every 7,62 m → 3 trees; 12 − 2 × 2,75 = 6,5 m
    const w = wideningOption(narrow)!;
    expect(w).toMatchObject({ target_m: 2.75, extra_m: 1.15, carriageway_after_m: 6.5, trees: 3 });
    expect(d.rows.find((r) => r.current.startsWith('En dar kaldırım 1,6 m'))!.change)
      .toBe("Kaldırımı 2,75 m'ye genişletme (1,15 m); 3 ağaç sığar, küçük taçlı çiçekli ağaç (erguvan); iki kaldırım da genişlerse taşıt yoluna 6,5 m kalır");
    const plan = streetPlan(narrow)!;
    expect(plan.basis).toContain("1,6 m kaldırım 2,75 m'ye genişletilirse");
    expect(plan.trees_m).toHaveLength(3);
  });

  it('still finds the tree when today\'s candidates were excluded for today\'s narrow strip', () => {
    const a = street({ photo: true });
    const narrow: Analysis = { ...a,
      measurements: [...a.measurements.map((m) => (m.key.startsWith('sidewalk_width') ? { ...m, value: 1.6 } : m)),
        { key: 'road_width', value: 12, unit: 'm', method: 'map', source: 'test', uncertainty: null, conflict_with: [] }],
      plant_candidates: filterPlantsImpl(a.plant_candidates, a.climate, { mode: 'corridor', candidate_strip_width_m: 0.2, irrigation: a.params.irrigation, light: a.params.light }) };
    expect(narrow.plant_candidates.find((p) => p.min_strip_width_m === 1)!.fit).toBe('excluded');
    expect(wideningOption(narrow)).toMatchObject({ trees: 3, tree: { name_tr: expect.stringContaining('erguvan') } });
  });
});

describe('sidewalk not measured', () => {
  it('gives the shade-tree count for a regulation-renewed sidewalk', () => {
    const a = street();
    const unknown: Analysis = { ...a, scenarios: [], measurements: a.measurements.map((m) => (m.key.startsWith('sidewalk_width') || m.key === 'candidate_strip_width' ? { ...m, value: null } : m)) };
    expect(streetDesign(unknown)!.rows.find((r) => r.basis === 'climate')!.change).toMatch(/^Kaldırım yönetmeliğe göre yenilenirse \d+ gölge ağacı, /);
  });
});

describe('one set of numbers across the result', () => {
  it('design decisions, table, comparison and plan speak about the same recommended alternative', () => {
    const a = street({ photo: true });
    const rec = recommendedScenario(a)!;
    expect(rec.id).toBe(compareAlternatives(a)!.recommended);
    expect(streetDesign(a)!.scenario!.id).toBe(rec.id);
    const green = designDecisions(a)!.find((d) => d.id === 'green_area')!;
    expect(green.answer).toContain(`${String(rec.metrics.planted_m2).replace('.', ',')} m²`);
    const trees = rec.allocations.find((x) => x.intervention_id === 'tree_planting')!.count!;
    expect(designDecisions(a)!.find((d) => d.id === 'trees')!.answer).toMatch(new RegExp(`^${trees} ağaç`));
    expect(streetPlan(a)!.trees_m).toHaveLength(trees);
  });
});

describe('audit fixes: road band and tree pits', () => {
  const withRoad = (a: Analysis, road: number): Analysis => ({ ...a, measurements: [...a.measurements.filter((m) => m.key !== 'road_width'),
    { key: 'road_width', value: road, unit: 'm', method: 'map', source: 'test', uncertainty: null, conflict_with: [] }] });

  it('never shows the building-to-building width as the carriageway', () => {
    // 12 m building to building, today's sidewalk 3,5 m on both sides → about 5 m carriageway.
    const road = streetPlan(withRoad(street({ photo: true }), 12))!.bands.find((b) => b.kind === 'road')!;
    expect(road.width_m).toBe(5);
    expect(road.label).toBe('Taşıt yolu yaklaşık 5 m (binadan binaya 12 m eksi iki kaldırım)');
    expect(road.label).not.toMatch(/Taşıt yolu 12/);
  });

  it('says when two sidewalks do not fit, and keeps unknown road width unknown', () => {
    const narrowRoad = streetPlan(withRoad(street({ photo: true }), 6))!.bands.find((b) => b.kind === 'road')!;
    expect(narrowRoad).toMatchObject({ width_m: null, label: 'Yol binadan binaya 6 m: iki yana 3,5 m kaldırım sığmıyor' });
    const none = streetPlan(street({ photo: true }))!.bands.find((b) => b.kind === 'road')!;
    expect(none).toMatchObject({ width_m: null, label: 'Taşıt yolu (genişlik bilinmiyor)' });
  });

  it('keeps the plan, the table and the widening on the same carriageway', () => {
    const a = street({ photo: true });
    const narrow = withRoad({ ...a, measurements: a.measurements.map((m) => (m.key.startsWith('sidewalk_width') ? { ...m, value: 1.6 } : m)) }, 12);
    const road = streetPlan(narrow)!.bands.find((b) => b.kind === 'road')!;
    expect(road.width_m).toBe(wideningOption(narrow)!.carriageway_after_m);
    expect(road.label).toContain('iki kaldırım genişlerse');
  });

  it('keeps the whole 1 × 1 m tree pit outside every obstacle, even with a zero end clearance', () => {
    const a = street({ photo: true });
    const obstacle = { start_m: 6, end_m: 9, reason: 'giriş' };
    const tight: Analysis = { ...a, params: { ...a.params, end_clearance_m: 0 }, geometry: { ...a.geometry!, excluded_intervals: [obstacle] } };
    const plan = streetPlan(tight)!;
    expect(plan.trees_m.length).toBeGreaterThan(0);
    for (const t of plan.trees_m) {
      const [lo, hi] = [t - plan.pit_m / 2, t + plan.pit_m / 2];
      expect(hi <= obstacle.start_m + 1e-9 || lo >= obstacle.end_m - 1e-9).toBe(true);
      expect(lo).toBeGreaterThanOrEqual(-1e-9);
      expect(hi).toBeLessThanOrEqual(plan.length_m + 1e-9);
    }
  });

  it('counts trees with the same pit-safe clearance in the scenario engine', () => {
    const base = street({ photo: true });
    const run = buildScenarios({ mode: 'corridor', goal: 'balanced', params: { ...base.params, end_clearance_m: 0 }, measurements: base.measurements,
      excluded_intervals: [], climate: base.climate, plant_candidates: base.plant_candidates, interventions, photo_facts: photoFacts(base.photo) });
    if (!run.ok) throw new Error('scenarios');
    const trees = run.value.scenarios.find((s) => s.goal === 'balanced')!.allocations.find((x) => x.intervention_id === 'tree_planting')!;
    const plant = base.plant_candidates.find((p) => p.id === trees.plant_id)!;
    const length = base.measurements.find((m) => m.key === 'corridor_length')!.value!;
    expect(trees.count).toBe(plantingCount(length, 0.5, plant.spacing_m));
  });
});
