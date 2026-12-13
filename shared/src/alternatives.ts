import { assessBikeLane } from './bikeLane.js';
import { CORRIDOR_EXTRA_PEDESTRIAN_M, GOAL_TR, WATER_TR } from './scenarios.js';
import type { Analysis, Scenario } from './schemas.js';

/**
 * Compares the design alternatives (scenarios) on six criteria and names the most balanced one. Every value comes from
 * the scenario engine, the catalog or the design parameters; nothing is estimated. A criterion without data is shown as
 * missing and the recommendation then says it is not final. "Most balanced" is a maximin rule, never an optimum claim.
 */
export type CriterionId = 'green' | 'shade' | 'water' | 'pedestrian' | 'rain' | 'feasibility';
export type CellRank = 'best' | 'mid' | 'worst' | 'equal' | 'unknown';
export interface CriterionCell {
  value: number | null;
  display: string;
  rank: CellRank;
}
export interface Criterion {
  id: CriterionId;
  label: string;
  better: 'higher' | 'lower';
  how: string;
}
export interface Alternative {
  scenario_id: string;
  label: string;
  valid: boolean;
  cells: Record<CriterionId, CriterionCell>;
}
export interface AlternativeComparison {
  criteria: Criterion[];
  alternatives: Alternative[];
  recommended: string | null;
  recommendation: string;
  missing: string[];
  /**
   * Bicycle path row for a street: depends on the road width only, so it is the same in every alternative and is not
   * used to pick the most balanced one. Null for a vacant lot.
   */
  bike: { label: string; how: string; display: string; summary: string } | null;
}

export const CRITERIA: Criterion[] = [
  { id: 'green', label: 'Yeşil alan kazanımı', better: 'higher', how: 'Bitkili alan, m² (senaryo motoru).' },
  { id: 'shade', label: 'Gölgelendirme potansiyeli', better: 'higher', how: 'Dikilecek ağaç sayısı (kaynaklı dikim aralığıyla).' },
  { id: 'water', label: 'Su tüketimi', better: 'lower', how: 'Seçilen bitkinin katalogdaki su ihtiyacı (düşük/orta/yüksek) × bitkili alan; litre değildir, yalnız seçenekleri sıralar.' },
  { id: 'pedestrian', label: 'Yaya erişilebilirliği', better: 'higher', how: 'Sokakta engelsiz yürüme genişliği (m); boş arazide yaya alanı (m²).' },
  { id: 'rain', label: 'Yağmur suyu yönetimi', better: 'higher', how: 'Su geçiren yüzey, m² (bitkili alan dahil).' },
  { id: 'feasibility', label: 'Uygulanabilirlik ve bakım', better: 'lower', how: 'Uygulamadan önce sahada doğrulanması gereken koşul sayısı. Bakım ihtiyacı için kaynaklı veri yok.' },
];

export const MAINTENANCE_GAP_TR = 'Bakım ihtiyacı (sulama sıklığı, budama, işçilik) için katalogda kaynaklı veri yok; uygulanabilirlik yalnız saha koşulu sayısıyla karşılaştırıldı. TODO(kaynak)';

const WATER_LEVEL: Record<'low' | 'medium' | 'high', number> = { low: 1, medium: 2, high: 3 };
const fmt = (v: number): string => String(Math.round(v * 100) / 100).replace('.', ',');

function cellValues(analysis: Analysis, s: Scenario): Record<CriterionId, { value: number | null; display: string }> {
  const trees = s.allocations.filter((a) => a.intervention_id === 'tree_planting');
  const treeCount = trees.length === 0 ? 0 : trees.some((a) => a.count === null) ? null : trees.reduce((n, a) => n + (a.count ?? 0), 0);
  const planted = s.allocations.filter((a) => (a.intervention_id === 'planting' || a.intervention_id === 'tree_planting') && ((a.area_m2 ?? 0) > 0 || (a.count ?? 0) > 0));
  let water: { value: number | null; display: string };
  if (planted.length === 0) water = { value: 0, display: 'Sulama gerekmez' };
  else {
    const needs = planted.map((a) => analysis.plant_candidates.find((p) => p.id === a.plant_id)?.water_need ?? null);
    const known = needs.filter((n): n is 'low' | 'medium' | 'high' => n !== null);
    water = known.length === needs.length
      ? (() => {
        // Relative index: the catalog's water need level (1–3) × planted area. Not litres; only ranks the alternatives.
        const worst = known.reduce((w, n) => (WATER_LEVEL[n] > WATER_LEVEL[w] ? n : w));
        const word = `${WATER_TR[worst][0]!.toLocaleUpperCase('tr')}${WATER_TR[worst].slice(1)}`;
        return { value: WATER_LEVEL[worst] * s.metrics.planted_m2, display: `${word} ihtiyaç, ${fmt(s.metrics.planted_m2)} m² bitki` };
      })()
      : { value: null, display: 'Bilinmiyor' };
  }
  const corridor = analysis.mode === 'corridor';
  const strip = analysis.measurements.find((m) => m.key === 'candidate_strip_width')?.value ?? 0;
  // Same widening the engine applied: the goal's extra pedestrian width, never more than the candidate strip.
  const walk = corridor ? analysis.params.pedestrian_clear_m + Math.min(CORRIDOR_EXTRA_PEDESTRIAN_M[s.goal], Math.max(0, strip)) : s.metrics.pedestrian_m2;
  const fieldChecks = s.conditions.length;
  return {
    green: { value: s.metrics.planted_m2, display: `${fmt(s.metrics.planted_m2)} m²` },
    shade: { value: treeCount, display: treeCount === null ? 'Bilinmiyor' : treeCount === 0 ? 'Ağaç yok' : `${treeCount} ağaç` },
    water,
    pedestrian: { value: walk, display: corridor ? `${fmt(walk)} m` : `${fmt(walk)} m²` },
    rain: { value: s.metrics.permeable_m2, display: `${fmt(s.metrics.permeable_m2)} m²` },
    feasibility: { value: fieldChecks, display: `${fieldChecks} saha koşulu` },
  };
}

/** 0 = worst, 1 = best among the valid alternatives; null when any valid alternative lacks the value. */
function normalized(values: (number | null)[], better: 'higher' | 'lower'): (number | null)[] {
  if (values.some((v) => v === null)) return values.map(() => null);
  const nums = values as number[];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return nums.map((v) => (max === min ? 1 : better === 'higher' ? (v - min) / (max - min) : (max - v) / (max - min)));
}

const fmt1 = (v: number): string => String(Math.round(v * 100) / 100).replace('.', ',');
function bikeRow(analysis: Analysis): AlternativeComparison['bike'] {
  if (analysis.mode !== 'corridor') return null;
  const b = assessBikeLane(analysis);
  const display = b.status === 'fits' || b.status === 'fits_no_parking' ? `İki yana ${fmt1(b.path_m)} m`
    : b.status === 'too_narrow' ? 'Önerilmedi: yol dar' : 'Yol genişliği bilinmiyor';
  return { label: 'Bisiklet yolu', how: `Yol genişliğine bağlıdır, seçenekten bağımsızdır; en dengeli seçimi etkilemez. Gereken yol genişliği en az ${fmt1(b.needed_road_m)} m.`, display, summary: b.summary };
}

export function compareAlternatives(analysis: Analysis): AlternativeComparison | null {
  if (analysis.scenarios.length < 2) return null;
  const valid = analysis.scenarios.filter((s) => s.valid);
  const raw = analysis.scenarios.map((s) => cellValues(analysis, s));
  const validIdx = analysis.scenarios.map((s, i) => (s.valid ? i : -1)).filter((i) => i >= 0);
  const norms: Record<string, (number | null)[]> = {};
  const missing: string[] = [];
  for (const c of CRITERIA) {
    const n = normalized(validIdx.map((i) => raw[i]![c.id].value), c.better);
    norms[c.id] = n;
    if (validIdx.length > 0 && n.some((v) => v === null)) missing.push(`${c.label}: bazı seçeneklerde veri yok.`);
  }
  missing.push(MAINTENANCE_GAP_TR);
  const bike = bikeRow(analysis);

  const alternatives: Alternative[] = analysis.scenarios.map((s, i) => {
    const pos = validIdx.indexOf(i);
    const cells = {} as Record<CriterionId, CriterionCell>;
    for (const c of CRITERIA) {
      const n = pos >= 0 ? norms[c.id]![pos] : null;
      const all = norms[c.id]!;
      const equal = all.length > 0 && all.every((v) => v === all[0]);
      const rank: CellRank = pos < 0 || n === null || n === undefined ? 'unknown' : equal ? 'equal' : n === 1 ? 'best' : n === 0 ? 'worst' : 'mid';
      cells[c.id] = { ...raw[i]![c.id], rank };
    }
    return { scenario_id: s.id, label: GOAL_TR[s.goal], valid: s.valid, cells };
  });

  if (valid.length === 0) return { criteria: CRITERIA, alternatives, recommended: null, recommendation: 'Geçerli seçenek yok; karşılaştırma yapılamadı.', missing, bike };
  if (valid.length === 1) {
    return { criteria: CRITERIA, alternatives, recommended: valid[0]!.id,
      recommendation: `Yalnız bir geçerli seçenek var (${GOAL_TR[valid[0]!.goal]}); karşılaştırma yapılamadı.`, missing, bike };
  }
  // Most balanced: last place on the fewest criteria; ties → larger normalized sum, then the requested goal (listed first).
  const usable = CRITERIA.filter((c) => norms[c.id]!.every((v) => v !== null));
  const lastPlace = (c: Criterion, pos: number) => norms[c.id]![pos] === 0;
  let best = 0;
  let bestKey: [number, number] = [-Infinity, -Infinity];
  validIdx.forEach((_, pos) => {
    const vals = usable.map((c) => norms[c.id]![pos]!);
    const key: [number, number] = [-usable.filter((c) => lastPlace(c, pos)).length, vals.reduce((a, b) => a + b, 0)];
    if (key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1] + 1e-9)) { best = pos; bestKey = key; }
  });
  const behind = usable.filter((c) => lastPlace(c, best)).map((c) => c.label.toLocaleLowerCase('tr'));
  const chosen = analysis.scenarios[validIdx[best]!]!;
  const weakest = usable.reduce((w, c) => (norms[c.id]![best]! < norms[w.id]![best]! ? c : w), usable[0]!);
  const strengths = usable.filter((c) => norms[c.id]![best] === 1 && !norms[c.id]!.every((v) => v === 1)).map((c) => c.label.toLocaleLowerCase('tr'));
  const parts = [
    `En dengeli seçenek: ${GOAL_TR[chosen.goal]}.`,
    strengths.length ? `Öne çıktığı ölçütler: ${strengths.join(', ')}.` : '',
    behind.length ? `En geride kaldığı ölçüt: ${behind.join(', ')}.` : norms[weakest.id]![best]! < 1 ? `En zayıf yanı: ${weakest.label.toLocaleLowerCase('tr')}.` : '',
    'Bu kesin en iyi (optimum) çözüm değildir: ölçülen değerlere göre en az ölçütte sonda kalan seçenektir.',
    missing.length > 1 ? 'Bazı ölçütlerde veri eksik; öneri kesin değildir.' : 'Bakım verisi eksik olduğu için öneri kesin değildir.',
  ].filter(Boolean);
  return { criteria: CRITERIA, alternatives, recommended: chosen.id, recommendation: parts.join(' '), missing, bike };
}

/**
 * The one scenario every result section speaks about: the most balanced valid alternative when there are several,
 * else the chosen goal if valid, else the first valid one, else the first one.
 */
export function recommendedScenario(analysis: Analysis): Scenario | null {
  const list = analysis.scenarios;
  const id = compareAlternatives(analysis)?.recommended ?? null;
  return list.find((s) => s.id === id && s.valid) ?? list.find((s) => s.valid && s.goal === analysis.goal) ?? list.find((s) => s.valid) ?? list[0] ?? null;
}
