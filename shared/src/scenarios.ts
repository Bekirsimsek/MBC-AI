/**
 * C7 · Scenario engine (docs/plan.md "Fiziksel kısıt ve senaryo optimizasyon motoru").
 * Splits the measured candidate area with fixed, transparent templates, checks hard constraints and never marks an
 * invalid scenario as valid. No LLM, no global-optimum claim, no carbon / temperature / water figures.
 * Template shares, widths and score weights are prototype design parameters, not regulation.
 */
import { freeSegments, plantingCount } from './geometry.js';
import { conflictTextTr, METHOD_LABEL_TR } from './measurements.js';
import { DRY_ARIDITY_INDEX } from './plants.js';
import { TREE_PIT_MIN_M, treeClearanceM } from './sidewalkStandard.js';
import type { Result } from './result.js';
import type {
  Allocation,
  EvidenceLink,
  Goal,
  Intervention,
  Measurement,
  MeasurementKey,
  PlantCandidate,
  Scenario,
  ScenarioInput,
} from './schemas.js';

type InterventionCategory = Intervention['category'];

export const GOALS: readonly Goal[] = ['balanced', 'ecological', 'social'];

/** Polygon template slots and the intervention ids they use (ids match the AI schema list). */
export const POLYGON_SLOTS = [
  { slot: 'green', intervention_id: 'planting', label_tr: 'Yeşil/bitkili', categories: ['planted'] },
  { slot: 'walkway', intervention_id: 'permeable_paving', label_tr: 'Geçirgen yürüyüş yolu', categories: ['permeable', 'pedestrian'] },
  { slot: 'social', intervention_id: 'seating', label_tr: 'Sosyal/oturma', categories: ['social'] },
  { slot: 'rain', intervention_id: 'rain_garden', label_tr: 'Yağmur bahçesi', categories: ['water', 'permeable'] },
] as const satisfies readonly { slot: string; intervention_id: string; label_tr: string; categories: readonly InterventionCategory[] }[];

/** Shares (%) per goal, in POLYGON_SLOTS order: green, walkway, social, rain garden. */
export const POLYGON_TEMPLATES: Record<Goal, readonly [number, number, number, number]> = {
  balanced: [40, 25, 20, 15],
  ecological: [55, 15, 10, 20],
  social: [25, 35, 35, 5],
};

/** Score weights per goal: planted, permeable, pedestrian, social. */
export const SCORE_WEIGHTS: Record<Goal, readonly [number, number, number, number]> = {
  balanced: [0.25, 0.25, 0.25, 0.25],
  ecological: [0.4, 0.3, 0.15, 0.15],
  social: [0.15, 0.15, 0.35, 0.35],
};

/** Corridor: extra pedestrian width per goal, metres (social +0.3 m per plan; balanced is the midpoint). */
export const CORRIDOR_EXTRA_PEDESTRIAN_M: Record<Goal, number> = { ecological: 0, balanced: 0.15, social: 0.3 };

/** Rounding tolerance for "allocated ≤ candidate" (docs/plan.md, constraint 1). */
const AREA_TOLERANCE_M2 = 1;

export const GOAL_TR: Record<Goal, string> = { balanced: 'Dengeli', ecological: 'Ekolojik', social: 'Sosyal/erişilebilirlik' };

const SITE_CONDITION = 'Uygulamaya hazır değildir: altyapı, mülkiyet, toprak ve yer altı hatları saha kontrolüyle doğrulanmalı.';
const COMMON_ASSUMPTIONS = [
  'Paylar, genişlikler ve skor ağırlıkları prototip tasarım parametresidir, mevzuat değildir.',
  'Dağılım şemasıdır, yerleşim değildir: müdahalelerin gerçek şekle sığması ayrıca kontrol edilmelidir.',
];

const fmt = (v: number, digits = 2): string => String(Math.round(v * 10 ** digits) / 10 ** digits).replace('.', ',');
const round2 = (v: number): number => Math.round(v * 100) / 100;

type Check = Scenario['checks'][number];

function measurementValue(ms: Measurement[], key: MeasurementKey): number | null {
  const m = ms.find((x) => x.key === key);
  return m && typeof m.value === 'number' ? m.value : null;
}

function findIntervention(interventions: Intervention[], id: string): Intervention | undefined {
  return interventions.find((i) => i.id === id);
}

/** Turkish name for user-facing text; falls back to the slot label, never to a raw id when avoidable. */
function nameOf(input: ScenarioInput, id: string): string {
  return findIntervention(input.interventions, id)?.name_tr ?? POLYGON_SLOTS.find((s) => s.intervention_id === id)?.label_tr ?? id;
}

/**
 * Prototype parameter (not regulation, not a sourced value): minimum area for a polygon intervention whose catalog
 * min_area_m2 is null, so a lot never gets e.g. a 1 m² rain garden. TODO(kaynak): replace with sourced minimums.
 */
export const PROTOTYPE_MIN_AREA_M2 = 5;

/** Categories an allocation counts towards: catalog counts_as (plus its own category) or the slot's default. */
function categoriesOf(interventions: Intervention[], id: string, fallback: readonly InterventionCategory[]): InterventionCategory[] {
  const record = findIntervention(interventions, id);
  if (!record) return [...fallback];
  return [...new Set([record.category, ...record.counts_as])];
}

interface Usage {
  allocation: Allocation;
  categories: InterventionCategory[];
}

function metricsOf(usages: Usage[], extraPedestrianM2: number, protectedKept: number): Scenario['metrics'] {
  const sum = (cat: InterventionCategory): number =>
    usages.reduce((s, u) => s + (u.categories.includes(cat) ? (u.allocation.area_m2 ?? 0) : 0), 0);
  const used = usages.reduce((s, u) => s + (u.allocation.area_m2 ?? 0), 0) + extraPedestrianM2;
  return {
    planted_m2: round2(sum('planted')),
    permeable_m2: round2(sum('permeable')),
    pedestrian_m2: round2(sum('pedestrian') + extraPedestrianM2),
    social_m2: round2(sum('social')),
    protected_kept_m2: round2(protectedKept),
    candidate_used_m2: round2(used),
  };
}

function scoreOf(goal: Goal, metrics: Scenario['metrics'], candidateM2: number): Scenario['score'] {
  const [w1, w2, w3, w4] = SCORE_WEIGHTS[goal];
  const numerator = w1 * metrics.planted_m2 + w2 * metrics.permeable_m2 + w3 * metrics.pedestrian_m2 + w4 * metrics.social_m2;
  const value = candidateM2 > 0 ? Math.round((numerator / candidateM2) * 10_000) / 10_000 : 0;
  return {
    value,
    formula:
      `S = (${fmt(w1)}·A_bitkili + ${fmt(w2)}·A_geçirgen + ${fmt(w3)}·A_yaya + ${fmt(w4)}·A_sosyal) / A_aday` +
      ` = ${fmt(numerator)} / ${fmt(candidateM2)}. Yalnız aynı alandaki senaryoları sıralar; sürdürülebilirlik sertifikası değildir.`,
  };
}

function conditionsFor(interventions: Intervention[], ids: string[], input: ScenarioInput): string[] {
  const out = [SITE_CONDITION];
  for (const id of ids) {
    const record = findIntervention(interventions, id);
    if (!record) out.push(`"${id}" katalogda yok; minimum alan/genişlik ve gereksinimleri doğrulanmadı.`);
    for (const req of record?.requires ?? []) out.push(`${record!.name_tr}: ${req} doğrulanmalı.`);
    if (record?.needs_permission) out.push(`${record.name_tr} için izin gerekir.`);
  }
  if (ids.includes('rain_garden')) {
    out.push('Yağmur bahçesi: drenaj ve zemin geçirgenliği saha kontrolüyle doğrulanmalı.');
    if (!input.climate || input.climate.annual_precip_mm === null) out.push('Yağış verisi yok; yağmur bahçesinin işe yarayıp yaramayacağını sahada kontrol edin.');
  }
  for (const m of input.measurements.filter((x) => x.conflict_with.length > 0)) {
    out.push(`Ölçüm çelişkisi — ${conflictTextTr(m)}; öncelik kuralına göre ${METHOD_LABEL_TR[m.method]} kullanıldı. Senaryo bu değere dayanır; ölçüyü veya çizimi sahada kontrol edin.`);
  }
  // A land-use lot is already scoped to the chosen plants; elsewhere crops never count as landscape plants.
  const landUseLot = input.mode === 'polygon' && input.params.land_use !== null;
  const pool = landUseLot ? input.plant_candidates : ornamental(input);
  const plantable = pool.filter((p) => p.fit !== 'excluded');
  // A land-use lot with no matching catalog record writes that gap itself instead of a misleading plant note.
  const landUseGap = landUseLot && pool.length === 0;
  if (!landUseGap && ids.some((id) => id === 'planting' || id === 'tree_planting' || id === 'urban_agriculture') && plantable.every((p) => p.fit !== 'suitable')) {
    out.push(
      pool.length === 0
        ? 'Bitki kataloğu yüklenemedi; bitki seçimi doğrulanmadı.'
        : plantable.length === 0
          ? 'Bu alanın koşullarında katalogdaki tüm bitkiler elendi; gerekçeler bitki listesinde.'
          : 'Bitkilerin bu yere uygunluğu tam doğrulanamadı; dikmeden önce sahada kontrol edin.',
    );
  }
  return [...new Set(out)];
}

/**
 * A rain garden is a planted basin that is wet after rain: it needs at least one non-excluded plant that tolerates wet
 * soil (catalog water_need "high", mapped from "Medium to wet / Wet / moisture loving"). With no plant list at all the
 * rule is not applied (the conditions already say plant choice is unverified).
 */
function rainGardenBlocked(input: ScenarioInput): boolean {
  const plants = ornamental(input);
  return plants.length > 0 && !plants.some((p) => p.fit !== 'excluded' && p.water_need === 'high');
}

/** Landscape plants: crops (vegetables, fruit/nut trees) are only offered when the user chose them for a lot. */
export function isOrnamental(p: Pick<PlantCandidate, 'type' | 'edible'>): boolean {
  return p.type !== 'vegetable' && p.edible !== 'yes';
}

function ornamental(input: ScenarioInput): PlantCandidate[] {
  return input.plant_candidates.filter(isOrnamental);
}

/** True when a catalog was given and every plant in it was excluded for this site. */
function allPlantsExcluded(input: ScenarioInput): boolean {
  const plants = ornamental(input);
  return plants.length > 0 && plants.every((p) => p.fit === 'excluded');
}

function permissionBlocked(input: ScenarioInput, id: string): boolean {
  const record = findIntervention(input.interventions, id);
  return Boolean(record?.needs_permission) && !input.params.allow_vehicle_conversion;
}

/** Common hard constraints; any failure makes the scenario invalid. */
function commonChecks(
  input: ScenarioInput,
  candidateM2: number,
  usages: Usage[],
  extraPedestrianM2: number,
): Check[] {
  const allocated = usages.reduce((s, u) => s + (u.allocation.area_m2 ?? 0), 0) + extraPedestrianM2;
  const takesSomething = (a: Allocation): boolean =>
    (a.area_m2 ?? 0) > 0 || (a.count ?? 0) > 0 || (a.area_m2 === null && a.count === null);
  const blocked = usages.filter((u) => takesSomething(u.allocation) && permissionBlocked(input, u.allocation.intervention_id));
  const areaIds = usages.filter((u) => (u.allocation.area_m2 ?? 0) > 0).map((u) => u.allocation.intervention_id);
  const repeated = [...new Set(areaIds.filter((id, i) => areaIds.indexOf(id) !== i))];
  return [
    { name: 'Aday alan var', passed: candidateM2 > 0, detail: `Aday alan ${fmt(candidateM2)} m².` },
    {
      name: 'Toplam alan aday alanı aşmaz',
      passed: allocated <= candidateM2 + AREA_TOLERANCE_M2,
      detail: `Ayrılan ${fmt(allocated)} m² ≤ aday ${fmt(candidateM2)} m² (1 m² yuvarlama payı).`,
    },
    {
      name: 'İzin gerektiren müdahale yalnız izinle',
      passed: blocked.length === 0,
      detail: blocked.length === 0 ? 'İzin gerektiren müdahale yok veya izin verildi.' : `İzinsiz: ${blocked.map((u) => nameOf(input, u.allocation.intervention_id)).join(', ')}.`,
    },
    {
      name: 'Alan iki kez sayılmaz',
      passed: repeated.length === 0,
      detail:
        repeated.length === 0
          ? 'Her müdahaleye ayrı alan ayrıldı; ortak kullanım yalnız metriklerde (counts_as) gösterilir.'
          : `Aynı müdahaleye birden fazla alan ayrıldı: ${repeated.map((id) => nameOf(input, id)).join(', ')}.`,
    },
  ];
}

function finish(
  goal: Goal,
  mode: ScenarioInput['mode'],
  input: ScenarioInput,
  candidateM2: number,
  usages: Usage[],
  extraPedestrianM2: number,
  protectedKept: number,
  extraChecks: Check[],
  extraReasons: string[],
  assumptions: string[],
  extraConditions: string[] = [],
  links: EvidenceLink[] = [],
): Scenario {
  const checks = [...commonChecks(input, candidateM2, usages, extraPedestrianM2), ...extraChecks];
  const nonEmpty = usages.some((u) => (u.allocation.area_m2 ?? 0) > 0 || (u.allocation.count ?? 0) > 0);
  const invalid_reasons = [...extraReasons, ...checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.detail}`)];
  if (!nonEmpty && invalid_reasons.length === 0) invalid_reasons.push('Hiçbir müdahaleye alan ayrılamadı.');
  const metrics = metricsOf(usages, extraPedestrianM2, protectedKept);
  return {
    id: `${mode}-${goal}`,
    goal,
    valid: invalid_reasons.length === 0 && nonEmpty && checks.every((c) => c.passed),
    invalid_reasons: [...new Set(invalid_reasons)],
    allocations: usages.map((u) => u.allocation),
    metrics,
    checks,
    score: scoreOf(goal, metrics, candidateM2),
    conditions: [...new Set([...conditionsFor(input.interventions, usages.map((u) => u.allocation.intervention_id), input), ...extraConditions])],
    assumptions: [...COMMON_ASSUMPTIONS, ...assumptions],
    ...(links.length > 0 ? { evidence_links: links } : {}),
  };
}

// ---------- Polygon mode ----------

/**
 * Splits `areaM2` by shares. Items below their minimum area drop to 0 and their share is spread proportionally over
 * the rest; repeated up to one round per item. Then whole m², rounding difference to the largest item, so the total
 * equals floor(areaM2). Returns null per item when everything dropped out.
 */
export function allocateShares(areaM2: number, shares: readonly number[], minAreas: readonly (number | null)[]): number[] {
  const active = shares.map((s) => s > 0);
  for (let round = 0; round < shares.length; round++) {
    const total = shares.reduce((s, v, i) => s + (active[i] ? v : 0), 0);
    if (total === 0) break;
    let dropped = false;
    shares.forEach((s, i) => {
      if (!active[i]) return;
      const min = minAreas[i];
      if (min !== null && min !== undefined && (areaM2 * s) / total < min) {
        active[i] = false;
        dropped = true;
      }
    });
    if (!dropped) break;
  }
  const total = shares.reduce((s, v, i) => s + (active[i] ? v : 0), 0);
  if (total === 0) return shares.map(() => 0);
  const raw = shares.map((s, i) => (active[i] ? (areaM2 * s) / total : 0));
  const rounded = raw.map((v) => Math.round(v));
  const target = Math.floor(areaM2 + 1e-9);
  const diff = target - rounded.reduce((a, b) => a + b, 0);
  if (diff !== 0) {
    let largest = 0;
    rounded.forEach((v, i) => {
      if (v > rounded[largest]!) largest = i;
    });
    rounded[largest] = rounded[largest]! + diff;
  }
  return rounded;
}

function polygonScenario(goal: Goal, input: ScenarioInput): Scenario {
  const candidate = measurementValue(input.measurements, 'candidate_area');
  const protectedKept = measurementValue(input.measurements, 'protected_area') ?? 0;
  const siteArea = measurementValue(input.measurements, 'site_area');
  const areaM2 = candidate ?? 0;
  const reasons: string[] = [];
  if (candidate === null) reasons.push('Aday alan bilinmiyor; önce sahayı çizin.');
  else if (candidate <= 0) reasons.push('Korunan alan sahanın tamamını kaplıyor; geçerli çözüm yok.');

  const noPlantFits = allPlantsExcluded(input);
  const noRainPlant = rainGardenBlocked(input);
  const shares = POLYGON_SLOTS.map((s, i) =>
    permissionBlocked(input, s.intervention_id) ||
    (noPlantFits && s.intervention_id === 'planting') ||
    (noRainPlant && s.intervention_id === 'rain_garden')
      ? 0
      : POLYGON_TEMPLATES[goal][i]!,
  );
  const catalogMins = POLYGON_SLOTS.map((s) => findIntervention(input.interventions, s.intervention_id)?.min_area_m2 ?? null);
  const mins = catalogMins.map((m) => m ?? PROTOTYPE_MIN_AREA_M2);
  const areas = areaM2 > 0 ? allocateShares(areaM2, shares, mins) : POLYGON_SLOTS.map(() => 0);

  const usages: Usage[] = POLYGON_SLOTS.map((s, i) => ({
    allocation: { intervention_id: s.intervention_id, area_m2: areas[i]!, length_m: null, count: null },
    categories: categoriesOf(input.interventions, s.intervention_id, s.categories),
  }));

  const minCheckFailures = usages.filter((u, i) => {
    const min = mins[i];
    const a = u.allocation.area_m2 ?? 0;
    return a > 0 && min != null && a < min;
  });
  const dropped = POLYGON_SLOTS.filter((s, i) => POLYGON_TEMPLATES[goal][i]! > 0 && areas[i] === 0 && areaM2 > 0);
  const assumptions = [`${GOAL_TR[goal]} şablonu: ${POLYGON_SLOTS.map((s, i) => `${s.label_tr} %${POLYGON_TEMPLATES[goal][i]}`).join(', ')}.`];
  if (noPlantFits) {
    assumptions.push("Bu koşullarda katalogdaki tüm bitkiler elendi; bitkili alan 0'a çekildi ve payı diğerlerine oransal dağıtıldı.");
  }
  if (noRainPlant) {
    assumptions.push(
      "Islak zemine dayanıklı (katalogda su ihtiyacı yüksek) uygun bitki kalmadığı için yağmur bahçesi 0'a çekildi; payı diğerlerine oransal dağıtıldı.",
    );
  }
  const droppedOther = dropped.filter(
    (s) => !(noPlantFits && s.intervention_id === 'planting') && !(noRainPlant && s.intervention_id === 'rain_garden'),
  );
  if (droppedOther.length > 0) {
    assumptions.push(
      `${droppedOther.map((s) => s.label_tr).join(', ')} minimum alanın altında kaldığı veya izin gerektirdiği için 0'a çekildi; payı diğerlerine oransal dağıtıldı.`,
    );
  }
  const prototypeMins = POLYGON_SLOTS.filter((_, i) => catalogMins[i] === null);
  if (prototypeMins.length > 0) {
    assumptions.push(
      `${prototypeMins.map((s) => s.label_tr).join(', ')} için katalogda kaynaklı en az alan yok; prototip parametresi olarak ${fmt(PROTOTYPE_MIN_AREA_M2)} m² kullanıldı (mevzuat veya kaynaklı değer değildir).`,
    );
  }

  const extraChecks: Check[] = [
    {
      name: 'Korunan alan ve yaya geçişi müdahaleye verilmez',
      passed: siteArea === null || areaM2 + protectedKept <= siteArea + AREA_TOLERANCE_M2,
      detail:
        siteArea === null
          ? `Korunan ${fmt(protectedKept)} m² aday alana dahil değil (saha alanı bilinmediği için toplam ayrıca doğrulanamadı).`
          : `Aday ${fmt(areaM2)} m² + korunan ${fmt(protectedKept)} m² ≤ saha ${fmt(siteArea)} m²; korunan alan müdahaleye verilmez.`,
    },
    {
      name: 'Her müdahale 0 veya minimum alanın üstünde',
      passed: minCheckFailures.length === 0,
      detail:
        minCheckFailures.length === 0
          ? 'Minimum alan koşulu sağlandı (katalog değeri veya prototip parametresi).'
          : `Minimumun altında: ${minCheckFailures.map((u) => nameOf(input, u.allocation.intervention_id)).join(', ')}.`,
    },
  ];
  if (areaM2 > 0 && areas.every((a) => a === 0)) reasons.push('Aday alan hiçbir müdahalenin minimum alanını karşılamıyor.');

  return finish(goal, 'polygon', input, areaM2, usages, 0, protectedKept, extraChecks, reasons, assumptions);
}

// ---------- Polygon mode with a chosen land use (trees or agriculture) ----------

/** Intervention ids used when the user picked a land use for a lot. */
export const LAND_USE_INTERVENTION: Record<'trees' | 'agriculture', string> = {
  trees: 'tree_planting',
  agriculture: 'urban_agriculture',
};

export const LAND_USE_TR: Record<'trees' | 'agriculture', string> = { trees: 'Ağaçlandırma', agriculture: 'Kent tarımı' };
export const FARMING_TR: Record<'greenhouse' | 'open_field', string> = { greenhouse: 'Sera', open_field: 'Açık tarım' };
export const GREENHOUSE_CONDITION_TR = 'Sera: taşıyıcı yapı, örtü, havalandırma ve gerekiyorsa ısıtma ile kurulum izni ayrıca planlanmalı.';
export const TREE_KIND_TR: Record<'fruit' | 'non_fruit', string> = { fruit: 'Meyveli ağaç', non_fruit: 'Meyvesiz ağaç (gölge/süs)' };

export const FRUIT_TREE_GAP_TR =
  'Katalogda kaynaklı meyve ağacı kaydı yok: tür, anaç, dikim aralığı ve bakım bir ziraat mühendisi veya fidanlıkla belirlenmeli. TODO(kaynak)';
export const AGRICULTURE_GAP_TR =
  'Katalogda kaynaklı ürün (sebze, tahıl vb.) kaydı yok: ürün seçimi ve ekim planı bir ziraat mühendisiyle yapılmalı. TODO(kaynak)';

/** Catalog plants that match a lot's land use: fruit/nut trees, non-fruit trees, or vegetables. */
export function landUsePlants<T extends Pick<PlantCandidate, 'type' | 'edible' | 'greenhouse'>>(
  landUse: 'trees' | 'agriculture',
  treeKind: 'fruit' | 'non_fruit' | null,
  plants: T[],
  farming: 'greenhouse' | 'open_field' | null = null,
): T[] {
  if (landUse === 'agriculture') {
    const vegetables = plants.filter((p) => p.type === 'vegetable');
    return farming === 'greenhouse' ? vegetables.filter((p) => p.greenhouse === 'yes') : vegetables;
  }
  const trees = plants.filter((p) => p.type === 'tree');
  return treeKind === 'fruit' ? trees.filter((p) => p.edible === 'yes') : trees.filter((p) => p.edible !== 'yes');
}

/**
 * One scenario for a lot whose use the user chose: the whole candidate area (protected area excluded) goes to tree
 * planting or urban agriculture. No count, yield, carbon or water figure is produced.
 */
function landUseScenario(landUse: 'trees' | 'agriculture', input: ScenarioInput): Scenario {
  const candidate = measurementValue(input.measurements, 'candidate_area');
  const protectedKept = measurementValue(input.measurements, 'protected_area') ?? 0;
  const siteArea = measurementValue(input.measurements, 'site_area');
  const areaM2 = candidate ?? 0;
  const reasons: string[] = [];
  if (candidate === null) reasons.push('Aday alan bilinmiyor; önce sahayı çizin.');
  else if (candidate <= 0) reasons.push('Korunan alan sahanın tamamını kaplıyor; geçerli çözüm yok.');

  const id = LAND_USE_INTERVENTION[landUse];
  const catalogMin = findIntervention(input.interventions, id)?.min_area_m2 ?? null;
  const min = catalogMin ?? PROTOTYPE_MIN_AREA_M2;
  const fruit = landUse === 'trees' && input.params.tree_kind === 'fruit';
  const chosen = landUsePlants(landUse, input.params.tree_kind, input.plant_candidates, input.params.farming);
  const noTreeFits = chosen.length > 0 && chosen.every((p) => p.fit === 'excluded');
  if (noTreeFits) {
    reasons.push(
      landUse === 'trees'
        ? 'Bu alanın koşullarında seçilen türdeki katalog ağaçlarının hepsi elendi; gerekçeler ağaç listesinde.'
        : 'Bu alanın koşullarında katalogdaki ürün gruplarının hepsi elendi; gerekçeler ürün listesinde.',
    );
  }

  const area = areaM2 > 0 && !noTreeFits ? Math.floor(areaM2 + 1e-9) : 0;
  const usages: Usage[] = [
    {
      allocation: { intervention_id: id, area_m2: area, length_m: null, count: null },
      categories: categoriesOf(input.interventions, id, ['planted']),
    },
  ];

  const assumptions = [
    `${LAND_USE_TR[landUse]}${landUse === 'trees' && input.params.tree_kind ? ` (${TREE_KIND_TR[input.params.tree_kind]})` : ''}${landUse === 'agriculture' && input.params.farming ? ` (${FARMING_TR[input.params.farming]})` : ''}: korunan alan dışındaki aday alanın tamamı bu kullanıma ayrıldı.`,
    'Giriş, bakım yolu ve sulama hattı için ayrıca yer gerekebilir; bu saha kararıdır ve alandan düşülmedi.',
    landUse === 'trees'
      ? 'Ağaç adedi her ağaç için ayrı hesaplandı: katalogdaki dikim aralığıyla kare düzen (aralık kaynaklı, kare düzen prototip varsayımı).'
      : 'Bitki adedi hesaplanmadı: tarla ekim aralığı için katalogda kaynaklı değer yok. TODO(kaynak)',
  ];
  if (catalogMin === null) {
    assumptions.push(`Katalogda kaynaklı en az alan yok; prototip parametresi olarak ${fmt(PROTOTYPE_MIN_AREA_M2)} m² kullanıldı (mevzuat veya kaynaklı değer değildir).`);
  }
  const extraConditions = [
    ...(landUse === 'agriculture' && input.params.farming === 'greenhouse' ? [GREENHOUSE_CONDITION_TR] : []),
    ...(chosen.length > 0 ? [] : fruit ? [FRUIT_TREE_GAP_TR] : landUse === 'agriculture' ? [AGRICULTURE_GAP_TR] : []),
  ];

  const extraChecks: Check[] = [
    {
      name: 'Korunan alan ve yaya geçişi müdahaleye verilmez',
      passed: siteArea === null || areaM2 + protectedKept <= siteArea + AREA_TOLERANCE_M2,
      detail:
        siteArea === null
          ? `Korunan ${fmt(protectedKept)} m² aday alana dahil değil (saha alanı bilinmediği için toplam ayrıca doğrulanamadı).`
          : `Aday ${fmt(areaM2)} m² + korunan ${fmt(protectedKept)} m² ≤ saha ${fmt(siteArea)} m²; korunan alan müdahaleye verilmez.`,
    },
    {
      name: 'Alan minimum alanın üstünde',
      passed: area === 0 || area >= min,
      detail: `${nameOf(input, id)} için en az ${fmt(min)} m² (${catalogMin === null ? 'prototip parametresi' : 'katalog değeri'}); ayrılan ${fmt(area)} m².`,
    },
  ];
  if (areaM2 > 0 && !noTreeFits && area < min) reasons.push(`Aday alan ${fmt(areaM2)} m²; ${nameOf(input, id)} için en az ${fmt(min)} m² gerekir.`);

  // Plant notes speak only about the chosen group (e.g. fruit trees), not the rest of the catalog.
  const scoped = { ...input, plant_candidates: chosen };
  const scenario = finish(input.goal, 'polygon', scoped, areaM2, usages, 0, protectedKept, extraChecks, reasons, assumptions, extraConditions);
  return { ...scenario, id: `polygon-${landUse}` };
}

// ---------- Corridor mode ----------

const BY_TYPE_PRIORITY: readonly PlantCandidate['type'][] = ['tree', 'shrub', 'groundcover', 'perennial', 'grass'];

/** Widest plant solution that fits the width: tree, then shrub, then groundcover/perennial/grass. */
const WATER_RANK: Record<string, number> = { low: 0, medium: 1, high: 2 };
export const WATER_TR: Record<'low' | 'medium' | 'high', string> = { low: 'düşük', medium: 'orta', high: 'yüksek' };
const lowerFirst = (s: string): string => s.charAt(0).toLocaleLowerCase('tr') + s.slice(1);

/** Aridity index below DRY_ARIDITY_INDEX (precipitation / ET0): water-saving plants come first. */
export function isDryClimate(input: Pick<ScenarioInput, 'climate'>): boolean {
  const a = input.climate?.aridity_index ?? null;
  return a !== null && a < DRY_ARIDITY_INDEX;
}

function bestPlant(input: ScenarioInput, widthM: number, dry = isDryClimate(input)): PlantCandidate | null {
  const usable = ornamental(input).filter(
    (p) => p.fit !== 'excluded' && p.min_strip_width_m !== null && p.min_strip_width_m <= widthM + 1e-9,
  );
  for (const type of BY_TYPE_PRIORITY) {
    const ofType = usable.filter((p) => p.type === type);
    if (ofType.length > 0) {
      // Prefer suitable over conditional, then the widest requirement (largest plant that still fits), then catalog order.
      return [...ofType].sort(
        (a, b) =>
          Number(b.fit === 'suitable') - Number(a.fit === 'suitable') ||
          (dry ? (WATER_RANK[a.water_need ?? ''] ?? 3) - (WATER_RANK[b.water_need ?? ''] ?? 3) : 0) ||
          b.min_strip_width_m! - a.min_strip_width_m!,
      )[0]!;
    }
  }
  return null;
}

/** Lowest-growing first: on a narrow strip a groundcover is the least risky unverified choice. Trees are never forced. */
const UNVERIFIED_TYPE_PRIORITY: readonly PlantCandidate['type'][] = ['groundcover', 'grass', 'perennial', 'shrub'];

/**
 * Fallback when no plant has a sourced strip width that fits: a non-excluded, non-tree plant whose catalog width is
 * unknown. It is only ever a conditional candidate; the caller labels it as unverified.
 */
function unverifiedWidthPlant(input: ScenarioInput): PlantCandidate | null {
  const usable = ornamental(input).filter((p) => p.fit !== 'excluded' && p.type !== 'tree' && p.min_strip_width_m === null);
  for (const type of UNVERIFIED_TYPE_PRIORITY) {
    const ofType = usable.filter((p) => p.type === type);
    if (ofType.length > 0) {
      // Smallest known mature width first (unknown last), then catalog order.
      return [...ofType].sort((a, b) => (a.mature_width_m ?? Infinity) - (b.mature_width_m ?? Infinity))[0]!;
    }
  }
  return null;
}

export const UNVERIFIED_WIDTH_NOTE =
  'ne kadar genişlik istediği kaynakta yok; şeride sığdığı sahada kontrol edilmeli';

function corridorScenario(goal: Goal, input: ScenarioInput): Scenario {
  const w = measurementValue(input.measurements, 'candidate_strip_width');
  const length = measurementValue(input.measurements, 'corridor_length');
  const effective = measurementValue(input.measurements, 'effective_length');
  const reasons: string[] = [];
  if (w === null || effective === null) reasons.push('Aday şerit genişliği veya etkin uzunluk bilinmiyor; önce enkesit çizin veya saha ölçüsü girin.');

  const width = w ?? 0;
  const sidewalkMin = measurementValue(input.measurements, 'sidewalk_width_min');
  const le = effective ?? 0;
  const candidateM2 = width * le;
  const extra = Math.min(CORRIDOR_EXTRA_PEDESTRIAN_M[goal], width);
  const strip = Math.max(0, width - extra);
  const extraPedestrianM2 = extra * le;
  const segments = length !== null ? freeSegments(length, input.excluded_intervals) : [le];

  const usages: Usage[] = [];
  const extraChecks: Check[] = [];
  const assumptions: string[] = [];
  const extraConditions: string[] = [];
  const links: EvidenceLink[] = [];
  const facts = input.photo_facts ?? null;
  const dryPick = isDryClimate(input);
  if (extra > 0) assumptions.push(`Yaya geçişi ${fmt(extra)} m genişletildi (prototip parametresi); kalan şerit ${fmt(strip)} m.`);

  if (width <= 0 && w !== null) reasons.push('Bu kesitte yaya geçişini ve tamponu koruyarak bitkilendirme alanı yok.');

  const permeable = findIntervention(input.interventions, 'permeable_paving');
  const permeableFits = !permeable || permeable.min_width_m === null || permeable.min_width_m <= strip + 1e-9;
  const addPermeable = (): void => {
    if (strip <= 0 || !permeableFits || permissionBlocked(input, 'permeable_paving')) return;
    usages.push({
      allocation: { intervention_id: 'permeable_paving', area_m2: round2(strip * le), length_m: round2(le), count: null },
      categories: categoriesOf(input.interventions, 'permeable_paving', ['permeable']),
    });
  };

  if (goal === 'social') {
    addPermeable();
    const seating = findIntervention(input.interventions, 'seating');
    if (seating && seating.min_width_m !== null && seating.min_width_m <= strip && !permissionBlocked(input, 'seating')) {
      usages.push({
        allocation: { intervention_id: 'seating', area_m2: null, length_m: null, count: null },
        categories: categoriesOf(input.interventions, 'seating', ['social']),
      });
      assumptions.push('Oturma yerlerinin aralığı ve adedi saha kararıdır; alan bütçesine eklenmedi.');
    }
  } else if (strip > 0) {
    const verified = bestPlant(input, strip);
    const plant = verified ?? unverifiedWidthPlant(input);
    if (plant) {
      const count = plantingCount(segments, plant.type === 'tree' ? treeClearanceM(input.params.end_clearance_m) : input.params.end_clearance_m, plant.spacing_m);
      if (plant.type === 'tree') {
        usages.push({
          allocation: { intervention_id: 'tree_planting', area_m2: null, length_m: round2(le), count, plant_id: plant.id },
          categories: categoriesOf(input.interventions, 'tree_planting', ['planted']),
        });
      }
      // Balanced + sealed ground seen in the photo (or permeable paving recommended): tree pits only, permeable paving between.
      const sealed = facts !== null && (facts.impervious.length > 0 || facts.recommended.includes('permeable_paving'));
      const pits = goal === 'balanced' && sealed && plant.type === 'tree' && count !== null && count > 0 && permeableFits && !permissionBlocked(input, 'permeable_paving');
      const plantedLength = pits ? Math.min(le, count! * TREE_PIT_MIN_M) : le;
      usages.push({
        allocation: { intervention_id: 'planting', area_m2: round2(strip * plantedLength), length_m: round2(plantedLength), count: plant.type === 'tree' ? null : count, plant_id: plant.id },
        categories: categoriesOf(input.interventions, 'planting', ['planted']),
      });
      if (pits && le - plantedLength > 0) {
        const paved = round2(strip * (le - plantedLength));
        usages.push({
          allocation: { intervention_id: 'permeable_paving', area_m2: paved, length_m: round2(le - plantedLength), count: null },
          categories: categoriesOf(input.interventions, 'permeable_paving', ['permeable']),
        });
        assumptions.push(`Ağaç çukurları en az ${fmt(TREE_PIT_MIN_M)} m uzunlukta (yönetmelik md. 10); şeridin kalanı su geçiren kaplama.`);
        links.push({
          basis: 'photo',
          observation: facts!.impervious.length > 0 ? `Geçirimsiz zemin: ${facts!.impervious.join('; ')}` : 'Yapay zekâ su geçiren kaplama önerdi',
          effect: `Şerit ${count} ağaç çukuru ve aralarında ${fmt(paved)} m² su geçiren kaplama olarak bölündü; yağmur suyu toprağa geçer.`,
        });
      }
      // Only claim the dry-climate rule when it actually changed the choice.
      const wetPick = verified && dryPick ? bestPlant(input, strip, false) : null;
      if (dryPick && plant.water_need && wetPick && wetPick.id !== plant.id) {
        links.push({ basis: 'climate', observation: `Kurak iklim: kuraklık indeksi ${fmt(input.climate!.aridity_index!)} (${fmt(DRY_ARIDITY_INDEX)} altı)`,
          effect: `Şeride sığan uygun bitkiler arasından su ihtiyacı daha düşük olan seçildi: ${plant.name_tr} (su ihtiyacı ${WATER_TR[plant.water_need]}), ${lowerFirst(wetPick.name_tr)} yerine.` });
      }
      if (facts && plant.type === 'tree' && facts.existing_trees.length > 0) {
        const marked = input.excluded_intervals.some((i) => /ağaç/i.test(i.reason));
        links.push({ basis: 'photo', observation: `Mevcut ağaç: ${facts.existing_trees.join('; ')}`,
          effect: marked ? 'Ağaç olarak girdiğiniz aralıklar dikim dışında bırakıldı; adet buna göre hesaplandı.' : 'Mevcut ağaçların yeri girilmedi; hesaplanan yeni ağaç sayısı üst sınırdır, mevcut ağaçların yanına dikilmez.' });
        if (!marked) extraConditions.push('Fotoğrafta mevcut ağaç var: yerlerini engel aralığı olarak girin; yeni ağaç sayısı ona göre azalır.');
      }
      if (facts && facts.bare_ground.length > 0) {
        links.push({ basis: 'photo', observation: `Çıplak toprak: ${facts.bare_ground.join('; ')}`,
          effect: `Bu yerler ${lowerFirst(plant.name_tr)} dikimine öncelikli; toprak zaten açık olduğu için kaplama sökülmez.` });
      }
      const widthNote = verified
        ? `en az ${fmt(plant.min_strip_width_m!)} m şerit, ${plant.fit === 'suitable' ? 'uygun' : 'sahada kontrol edilmeli'}`
        : UNVERIFIED_WIDTH_NOTE;
      if (!verified) extraConditions.push(`${plant.name_tr}: ${UNVERIFIED_WIDTH_NOTE}; saha kontrolü gerekir.`);
      assumptions.push(
        `Bitki: ${plant.name_tr} (${widthNote}).` +
          (count === null ? ' Dikim aralığı katalogda yok; adet hesaplanmadı.' : ` Adet: engelsiz aralıklar için ⌊(ℓ − 2·${fmt(input.params.end_clearance_m)}) / ${fmt(plant.spacing_m!)}⌋ + 1.`),
      );
    } else {
      addPermeable();
      if (usages.length > 0) {
        assumptions.push('Kaynaklı genişlik bilgisiyle sığan bitki yok; alternatif olarak su geçiren zemin önerildi; sahada kontrol edin.');
      }
    }
  }

  const widthFailures = usages.filter((u) => {
    const record = findIntervention(input.interventions, u.allocation.intervention_id);
    return record?.min_width_m != null && record.min_width_m > strip + 1e-9;
  });
  extraChecks.push(
    {
      name: 'Yaya geçişi ve tampon korunur',
      passed:
        strip + extra <= width + 1e-9 &&
        (sidewalkMin === null || input.params.pedestrian_clear_m + input.params.buffer_m + width <= sidewalkMin + 0.01),
      detail:
        `Yaya ${fmt(input.params.pedestrian_clear_m + extra)} m + tampon ${fmt(input.params.buffer_m)} m ayrıldı; müdahale şeridi ${fmt(strip)} m` +
        (sidewalkMin === null
          ? ' (kaldırım genişliği bilinmediği için toplam ayrıca doğrulanamadı).'
          : `; yaya + tampon + aday şerit ${fmt(input.params.pedestrian_clear_m + input.params.buffer_m + width)} m ≤ en dar kaldırım ${fmt(sidewalkMin)} m.`),
    },
    {
      name: 'Müdahaleler minimum genişliği sağlar',
      passed: widthFailures.length === 0,
      detail: widthFailures.length === 0 ? 'Katalogda minimum genişliği olan müdahaleler şeride sığıyor.' : `Sığmayan: ${widthFailures.map((u) => nameOf(input, u.allocation.intervention_id)).join(', ')}.`,
    },
  );
  if (strip > 0 && usages.length === 0) reasons.push('Kalan şeride sığan, kaynakla doğrulanmış müdahale yok.');

  if (facts && facts.blocking_obstacles.length > 0) {
    const what = facts.blocking_obstacles.join('; ');
    extraConditions.push(`Fotoğrafta yürüyüşü kapatan engel var (${what}): engelsiz yürüme alanı ancak bu engel kaldırılır veya yol tarafındaki şeride alınırsa sağlanır.`);
    links.push({ basis: 'photo', observation: `Yaya engeli: ${what}`,
      effect: `Engelin kaldırılması bu seçeneğin koşullarına eklendi; ${fmt(input.params.pedestrian_clear_m + extra)} m yürüme alanı engelsiz kalmalı.` });
  }
  const hasTrees = usages.some((u) => u.allocation.intervention_id === 'tree_planting' && (u.allocation.count ?? 0) > 0);
  if (facts?.recommended.includes('shade_structure') && !hasTrees) {
    extraConditions.push('Yapay zekâ gölgelik önerdi; ağaç olmayan bu seçenekte gölge için gölgelik düşünülebilir (ölçüsü ve maliyeti için kaynaklı veri yok).');
  }
  if (facts?.recommended.includes('rain_garden') && goal === 'ecological') {
    extraConditions.push('Yapay zekâ yağmur bahçesi önerdi; şerit drenajı ve zemin geçirgenliği bilinmediği için boyutlandırılmadı, sahada kontrol edin.');
  }

  return finish(goal, 'corridor', input, candidateM2, usages, extraPedestrianM2, 0, extraChecks, reasons, assumptions, extraConditions, links);
}

/** S2 engine behind buildScenarios: one scenario per goal, the requested goal first. Invalid ones carry reasons. */
export function buildScenariosImpl(input: ScenarioInput): Result<{ scenarios: Scenario[] }> {
  if (!input || (input.mode !== 'polygon' && input.mode !== 'corridor')) {
    return { ok: false, errors: [{ code: 'SCENARIO_INPUT_INVALID', message_tr: 'Senaryo girdisi eksik veya geçersiz.' }] };
  }
  const landUse = input.mode === 'polygon' ? (input.params.land_use ?? null) : null;
  const order = [input.goal, ...GOALS.filter((g) => g !== input.goal)];
  const scenarios = landUse
    ? [landUseScenario(landUse, input)]
    : order.map((goal) => (input.mode === 'polygon' ? polygonScenario(goal, input) : corridorScenario(goal, input)));

  // Safety net: a scenario with any failed check or reason is never valid.
  for (const s of scenarios) {
    if (s.valid && (s.invalid_reasons.length > 0 || s.checks.some((c) => !c.passed))) s.valid = false;
  }

  const validCount = scenarios.filter((s) => s.valid).length;
  const warnings: string[] = [];
  if (validCount === 0) warnings.push('Geçerli senaryo yok. Nedenler her senaryonun altında yazıyor.');
  else if (validCount < 2 && !landUse) warnings.push(`Yalnız ${validCount} geçerli senaryo üretilebildi; karşılaştırma için en az iki geçerli senaryo yok.`);
  if (!input.climate) {
    warnings.push(landUse ? 'İklim verisi yok; ağaç ve bitkilerin bu yere uygunluğunu sahada kontrol edin.' : 'İklim verisi yok; bitki ve yağmur bahçesi önerilerini sahada kontrol edin.');
  }
  return { ok: true, value: { scenarios }, warnings };
}
