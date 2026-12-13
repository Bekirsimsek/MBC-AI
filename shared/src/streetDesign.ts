import { biggestTreeFitting } from './designDecisions.js';
import { freeSegments, plantingCount } from './geometry.js';
import { photoFacts } from './photoFacts.js';
import { lotTreeCount } from './lotPlan.js';
import { recommendedScenario } from './alternatives.js';
import { DRY_ARIDITY_INDEX, filterPlantsImpl } from './plants.js';
import { GOAL_TR, landUsePlants } from './scenarios.js';
import { assessBikeLane, BIKE_REGULATION_SHORT_TR } from './bikeLane.js';
import { assessSidewalk, STREET_USE_TR, treeClearanceM, TREE_STRIP_MIN_M } from './sidewalkStandard.js';

const REGULATION_SHORT_TR = 'Kaldırım yönetmeliği (RG 7.11.2023)';
import type { Analysis, PlantCandidate, Scenario } from './schemas.js';

/**
 * "Sokağa özel tasarım": each photo observation, climate fact, map or regulation fact of this street is turned into a
 * concrete change and its purpose ("Mevcut durum → Önerilen dönüşüm → Amaç"). Deterministic: the photo AI only names
 * what it saw; every number comes from the engines, the climate summary or the regulation table.
 */
export type DesignBasis = 'photo' | 'climate' | 'map' | 'regulation';
export interface StreetDesignRow {
  current: string;
  change: string;
  purpose: string;
  basis: DesignBasis;
  source: string;
}
export interface StreetDesign {
  rows: StreetDesignRow[];
  /** live: a real photo analysis was used; mock: test data, ignored; none: no photo. */
  photo: 'live' | 'mock' | 'none';
  /** The scenario the numbers in the table come from. */
  scenario: Scenario | null;
}

export const BASIS_TR: Record<DesignBasis, string> = { photo: 'Fotoğraf', climate: 'İklim', map: 'Harita', regulation: 'Yönetmelik' };

const INTERVENTION_TR: Record<string, { change: string; purpose: string }> = {
  planting: { change: 'Bitkilendirme', purpose: 'Yeşil alan artışı' },
  tree_planting: { change: 'Ağaç dikimi', purpose: 'Gölge ve ısı adası etkisinin azaltılması' },
  permeable_paving: { change: 'Su geçiren kaplama', purpose: 'Yağmur suyu yönetimi' },
  rain_garden: { change: 'Yağmur bahçesi', purpose: 'Yağmur suyu yönetimi' },
  shade_structure: { change: 'Gölgelik', purpose: 'Yaya konforu ve gölge' },
  accessible_walkway: { change: 'Engelsiz yürüme yolu', purpose: 'Erişilebilirlik' },
  seating: { change: 'Oturma yeri', purpose: 'Sosyal kullanım' },
  bike_parking: { change: 'Bisiklet park yeri', purpose: 'Sürdürülebilir ulaşım' },
};

const fmt = (v: number): string => String(Math.round(v * 10) / 10).replace('.', ',');
/** Widths keep centimetres (regulation bands are 0,25 m steps). */
const fmtM = (v: number): string => String(Math.round(v * 100) / 100).replace('.', ',');
const clean = (s: string): string => s.trim().replace(/\.$/, '');

/** The scenario the design follows: the most balanced alternative (same one the comparison and the plan show). */
export function designScenario(analysis: Analysis): Scenario | null {
  return recommendedScenario(analysis);
}

function allocation(s: Scenario | null, id: string) {
  return s?.valid ? s.allocations.find((a) => a.intervention_id === id && ((a.area_m2 ?? 0) > 0 || (a.count ?? 0) > 0)) ?? null : null;
}

function plantName(analysis: Analysis, id: string | null | undefined): string | null {
  const p = id ? analysis.plant_candidates.find((x) => x.id === id) : undefined;
  return p ? p.name_tr.charAt(0).toLocaleLowerCase('tr') + p.name_tr.slice(1) : null;
}

/** Sidewalk not measured: trees for a sidewalk renewed to the regulation (1 m tree strip), as in the design decisions. */
function renewalTrees(analysis: Analysis): string | null {
  const length = analysis.measurements.find((m) => m.key === 'corridor_length')?.value ?? null;
  // Today's candidates were checked against today's (too narrow) strip; check them again for the widened 1 m strip.
  const widened = filterPlantsImpl(analysis.plant_candidates, analysis.climate,
    { mode: 'corridor', candidate_strip_width_m: TREE_STRIP_MIN_M, irrigation: analysis.params.irrigation, light: analysis.params.light });
  const tree = biggestTreeFitting(widened, TREE_STRIP_MIN_M);
  if (length === null || !tree) return null;
  const count = plantingCount(freeSegments(length, analysis.geometry?.excluded_intervals ?? []), treeClearanceM(analysis.params.end_clearance_m), tree.spacing_m);
  return count === null ? null : `Kaldırım yönetmeliğe göre yenilenirse ${count} gölge ağacı, ${plantName(analysis, tree.id)}`;
}

export interface Widening {
  sidewalk_now_m: number;
  target_m: number;
  extra_m: number;
  /** Building-to-building width, when known. */
  road_m: number | null;
  /** Carriageway left if both sidewalks are widened to the target; null when the road width is unknown. */
  carriageway_after_m: number | null;
  tree: PlantCandidate | null;
  trees: number | null;
}

/**
 * Today's sidewalk cannot hold a tree: how wide it must become for one (regulation bands + 1 m soil strip), how many
 * trees would then fit, and what the carriageway keeps. No minimum carriageway is assumed: that is the municipality's call.
 */
export function wideningOption(analysis: Analysis): Widening | null {
  if (analysis.mode !== 'corridor') return null;
  const s = assessSidewalk(analysis.measurements, analysis.params);
  if (s.sidewalk_min_m === null || (s.planting !== 'none' && s.planting !== 'low_planting')) return null;
  const target = s.with_trees_m;
  const length = analysis.measurements.find((m) => m.key === 'corridor_length')?.value ?? null;
  // Today's candidates were checked against today's (too narrow) strip; check them again for the widened 1 m strip.
  const widened = filterPlantsImpl(analysis.plant_candidates, analysis.climate,
    { mode: 'corridor', candidate_strip_width_m: TREE_STRIP_MIN_M, irrigation: analysis.params.irrigation, light: analysis.params.light });
  const tree = biggestTreeFitting(widened, TREE_STRIP_MIN_M);
  const trees = tree && length !== null ? plantingCount(freeSegments(length, analysis.geometry?.excluded_intervals ?? []), treeClearanceM(analysis.params.end_clearance_m), tree.spacing_m) : null;
  const road = s.road_width_m;
  return { sidewalk_now_m: s.sidewalk_min_m, target_m: target, extra_m: Math.round((target - s.sidewalk_min_m) * 100) / 100, road_m: road,
    carriageway_after_m: road === null ? null : Math.round((road - 2 * target) * 100) / 100, tree, trees };
}

/** The street design table; null for a vacant lot. */
export function streetDesign(analysis: Analysis): StreetDesign | null {
  if (analysis.mode !== 'corridor') return null;
  const rows: StreetDesignRow[] = [];
  const s = assessSidewalk(analysis.measurements, analysis.params);
  // Today's sidewalk cannot hold a planting strip: no scenario numbers are offered as a design.
  const scenario = s.planting === 'none' ? null : designScenario(analysis);
  const facts = photoFacts(analysis.photo);
  const photo = facts ? 'live' : analysis.photo?.status === 'ok' ? 'mock' : 'none';
  const photoSrc = facts ? `Fotoğraf analizi (${facts.model})` : '';
  const trees = allocation(scenario, 'tree_planting');
  const planting = allocation(scenario, 'planting');
  const paving = allocation(scenario, 'permeable_paving');
  const goalNote = scenario?.valid ? `; ${GOAL_TR[scenario.goal].toLocaleLowerCase('tr')} seçenek` : '';

  // Photo: what is already green is kept.
  for (const d of [...(facts?.existing_trees ?? []), ...(facts?.vegetation ?? [])]) {
    rows.push({ current: clean(d), change: 'Ağaçları ve yeşil dokuyu koruma; yeni dikim bunların arasına yapılır', purpose: 'Biyoçeşitlilik ve mevcut gölgenin korunması', basis: 'photo', source: photoSrc });
  }
  // Photo: bare soil is planted first.
  for (const d of facts?.bare_ground ?? []) {
    const how = planting ? `Uygun alanlarda bitkilendirme: yaklaşık ${fmt(planting.area_m2 ?? 0)} m² bitkili şerit${plantName(analysis, planting.plant_id) ? `, ${plantName(analysis, planting.plant_id)}` : ''}${goalNote}`
      : s.planting === 'none' ? 'Kaldırım genişletildiğinde bu yerler önce bitkilendirilir; bugünkü kaldırımda bitki şeridi kalmıyor' : 'Uygun alanlarda bitkilendirme';
    rows.push({ current: clean(d), change: how, purpose: 'Yeşil alan artışı', basis: 'photo', source: photoSrc });
  }
  // Photo: sealed ground gets permeable paving where possible.
  if (facts && facts.impervious.length > 0) {
    const how = paving ? `Uygun noktalarda su geçiren kaplama: yaklaşık ${fmt(paving.area_m2 ?? 0)} m²${goalNote}`
      : s.planting === 'none' ? 'Kaldırım yenilenirken su geçiren kaplama kullanılması' : 'Uygun noktalarda su geçiren kaplama';
    rows.push({ current: facts.impervious.map(clean).join('; '), change: how, purpose: 'Yağmur suyu yönetimi', basis: 'photo', source: photoSrc });
  }
  // Photo: blocking obstacles leave the walking band.
  for (const d of facts?.blocking_obstacles ?? []) {
    rows.push({ current: `Yürüyüşü kapatan engel: ${clean(d)}`, change: `Engeli kaldırma veya yol tarafındaki şeride alma; en az ${fmt(s.required.net_walk_m)} m engelsiz yürüme alanı`, purpose: 'Erişilebilirlik ve yaya güvenliği', basis: 'photo', source: `${photoSrc}; ${REGULATION_SHORT_TR}` });
  }
  // Map / user: who uses the street.
  if (analysis.params.street_use === 'public_services') {
    rows.push({ current: `Sokak kullanımı: ${STREET_USE_TR.public_services.toLocaleLowerCase('tr')}`, change: `Güvenli ve engelsiz yaya koridoru: kaldırım en az ${fmt(s.required.total_m)} m, net yürüme alanı ${fmt(s.required.net_walk_m)} m`, purpose: 'Yaya güvenliği (okul, hastane, kamu binası çevresi)', basis: 'map', source: `Sokak kullanımı (harita veya sizin seçiminiz); ${REGULATION_SHORT_TR}` });
  }
  // Regulation: a sidewalk below the minimum is widened first.
  const widen = wideningOption(analysis);
  if (widen) {
    const parts = [`Kaldırımı ${fmtM(widen.target_m)} m'ye genişletme (${fmtM(widen.extra_m)} m)`];
    if (widen.trees !== null && widen.tree) parts.push(`${widen.trees} ağaç sığar, ${plantName(analysis, widen.tree.id)}`);
    if (widen.carriageway_after_m !== null) parts.push(`iki kaldırım da genişlerse taşıt yoluna ${fmtM(widen.carriageway_after_m)} m kalır`);
    rows.push({ current: `En dar kaldırım ${fmtM(widen.sidewalk_now_m)} m; ağaç için yer yok`, change: parts.join('; '), purpose: 'Gölge ağacı için yer açmak, yönetmeliğe uygunluk',
      basis: 'regulation', source: `${REGULATION_SHORT_TR}, md. 5 ve 8; bitki kataloğu${widen.road_m !== null ? '; yol genişliği' : ''}` });
  } else if (s.meets_minimum === 'no' || s.accessible === 'no') {
    rows.push({ current: `En dar kaldırım ${fmt(s.sidewalk_min_m ?? 0)} m`, change: `Kaldırımı en az ${fmt(s.required.total_m)} m'ye genişletme`, purpose: 'Yönetmeliğe uygunluk ve engelli erişimi', basis: 'regulation', source: REGULATION_SHORT_TR });
  }
  // Regulation: a bicycle path where the street is wide enough, or why not.
  const bike = assessBikeLane(analysis);
  if (bike.status === 'fits' || bike.status === 'fits_no_parking') {
    rows.push({ current: `Yol binadan binaya ${fmtM(bike.road_width_m!)} m; bisiklet yolu yok`,
      change: `İki yana ${fmtM(bike.path_m)} m tek yönlü ayrılmış bisiklet yolu, taşıt yolundan ${fmtM(bike.buffer_m)} m emniyet şeridiyle; taşıt yoluna ${fmtM(bike.carriageway_after_m!)} m kalır${bike.status === 'fits_no_parking' ? '; bisiklet yolu boyunca park kaldırılır' : ''}`,
      purpose: 'Sürdürülebilir ulaşım ve bisikletli güvenliği', basis: 'regulation', source: `${BIKE_REGULATION_SHORT_TR}, md. 7, Ek-1 ve Ek-3; yol genişliği` });
  } else if (bike.status === 'too_narrow') {
    rows.push({ current: `Yol binadan binaya ${fmtM(bike.road_width_m!)} m`,
      change: `Bisiklet yolu önerilmedi: iki yana bisiklet yolu için en az ${fmtM(bike.needed_road_m)} m gerekir; yer kaldırım ve ağaç şeridine bırakıldı`,
      purpose: 'Yaya güvenliği ve gölge ağaçlarının korunması', basis: 'regulation', source: `${BIKE_REGULATION_SHORT_TR}; ${REGULATION_SHORT_TR}` });
  }
  // Climate: heat → shade trees.
  const hot = analysis.climate?.hot_days_over_30_per_year ?? null;
  if (hot !== null && hot > 0) {
    const change = trees
      ? `Gölge ağaçları: ${trees.count} ağaç${plantName(analysis, trees.plant_id) ? `, ${plantName(analysis, trees.plant_id)}` : ''}${goalNote}`
      : widen?.trees ? `Kaldırım ${fmtM(widen.target_m)} m'ye genişletilirse ${widen.trees} gölge ağacı`
      : s.planting === 'none' || s.planting === 'low_planting' ? 'Ağaç sığmıyor: gölge için kaldırım genişletilmeli veya gölgelik kurulmalı' : renewalTrees(analysis) ?? 'Gölgelendirme sağlayan ağaçlar';
    rows.push({ current: `Yılda ortalama ${fmt(hot)} gün 30 °C üstü`, change, purpose: 'Isı adası etkisinin azaltılması', basis: 'climate', source: 'Open-Meteo / ERA5' });
  }
  // Climate: dry summers → drought-tolerant plants and drip irrigation.
  const aridity = analysis.climate?.aridity_index ?? null;
  if (aridity !== null && aridity < DRY_ARIDITY_INDEX) {
    const summer = analysis.climate?.summer_precip_mm ?? null;
    rows.push({ current: `Kurak iklim: kuraklık indeksi ${fmt(aridity)}${summer !== null ? `, yaz yağışı ${fmt(summer)} mm` : ''}`, change: 'Kuraklığa dayanıklı (su ihtiyacı düşük) bitkiler ve damla sulama', purpose: 'Su tasarrufu', basis: 'climate', source: 'Open-Meteo / ERA5; bitki kataloğu (su ihtiyacı)' });
  }
  // Photo: places the AI marked as suitable, and recommendations not covered above.
  const photoOk = analysis.photo?.status === 'ok' && facts ? analysis.photo : null;
  for (const z of photoOk?.candidate_zones ?? []) {
    const uses = z.suggested_uses.map((u) => INTERVENTION_TR[u]!);
    if (uses.length === 0) continue;
    rows.push({ current: clean([z.location_hint, z.description].filter(Boolean).join(': ')), change: uses.map((u) => u.change).join(', '), purpose: [...new Set(uses.map((u) => u.purpose))].join(', '), basis: 'photo', source: photoSrc });
  }
  const covered = new Set(['planting', 'tree_planting', 'permeable_paving', ...(photoOk?.candidate_zones.flatMap((z) => z.suggested_uses) ?? [])]);
  for (const r of photoOk?.recommended_interventions ?? []) {
    if (covered.has(r.intervention_id)) continue;
    covered.add(r.intervention_id);
    const u = INTERVENTION_TR[r.intervention_id]!;
    rows.push({ current: clean(r.rationale), change: `${u.change} (ölçüsü için kaynaklı veri yok)`, purpose: u.purpose, basis: 'photo', source: photoSrc });
  }
  return { rows, photo, scenario };
}

/**
 * Default tree for a lot plan: among the chosen kind's non-excluded trees with a known spacing that fit at least once,
 * the largest crown (widest spacing), suitable before conditional. Numbers come from lotLayout.
 */
export function defaultLotTree(analysis: Analysis): { tree: PlantCandidate; count: number } | null {
  if (analysis.mode !== 'polygon' || analysis.params.land_use !== 'trees') return null;
  const pool = landUsePlants('trees', analysis.params.tree_kind, analysis.plant_candidates).filter((p) => p.fit !== 'excluded' && p.spacing_m !== null);
  const fitted = pool.map((tree) => ({ tree, count: lotTreeCount(analysis, tree) ?? 0 })).filter((x) => x.count > 0);
  return fitted.sort((a, b) => Number(b.tree.fit === 'suitable') - Number(a.tree.fit === 'suitable') || b.tree.spacing_m! - a.tree.spacing_m!)[0] ?? null;
}

/** "Bu alana özel tasarım" for a vacant lot: the same Mevcut durum → Önerilen dönüşüm → Amaç table. */
export function lotDesign(analysis: Analysis): StreetDesign | null {
  if (analysis.mode !== 'polygon') return null;
  const rows: StreetDesignRow[] = [];
  const facts = photoFacts(analysis.photo);
  const photo = facts ? 'live' : analysis.photo?.status === 'ok' ? 'mock' : 'none';
  const photoSrc = facts ? `Fotoğraf analizi (${facts.model})` : '';
  const trees = analysis.params.land_use === 'trees';
  const pick = defaultLotTree(analysis);
  for (const d of [...(facts?.existing_trees ?? []), ...(facts?.vegetation ?? [])]) {
    rows.push({ current: clean(d), change: 'Mevcut ağaç ve bitkileri koruma; yerlerini çizimde "dokunulmayacak yer" olarak işaretleyin', purpose: 'Biyoçeşitlilik ve mevcut gölgenin korunması', basis: 'photo', source: photoSrc });
  }
  for (const d of facts?.bare_ground ?? []) {
    rows.push({ current: clean(d), change: trees ? 'Ağaç dikimine ilk bu yerlerden başlama' : 'Ekime ilk bu yerlerden başlama', purpose: 'Yeşil alan artışı', basis: 'photo', source: photoSrc });
  }
  if (facts && facts.impervious.length > 0) {
    rows.push({ current: facts.impervious.map(clean).join('; '), change: 'Beton ve asfaltı sökme, toprağı test ettirme', purpose: 'Yağmur suyunun toprağa geçmesi ve köklerin gelişmesi', basis: 'photo', source: photoSrc });
  }
  for (const d of facts?.blocking_obstacles ?? []) {
    rows.push({ current: `Alanda engel: ${clean(d)}`, change: 'Kaldırma ya da yerini dokunulmayacak yer olarak çizme', purpose: 'Güvenli uygulama', basis: 'photo', source: photoSrc });
  }
  const hot = analysis.climate?.hot_days_over_30_per_year ?? null;
  if (trees && hot !== null && hot > 0) {
    rows.push({ current: `Yılda ortalama ${fmt(hot)} gün 30 °C üstü`, change: pick ? `Gölge ağaçları: ${pick.count} ağaç, ${plantName(analysis, pick.tree.id)} (${fmtM(pick.tree.spacing_m!)} m arayla)` : 'Gölgelendirme sağlayan ağaçlar',
      purpose: 'Isı adası etkisinin azaltılması', basis: 'climate', source: 'Open-Meteo / ERA5; bitki kataloğu (dikim aralığı)' });
  }
  const aridity = analysis.climate?.aridity_index ?? null;
  if (aridity !== null && aridity < DRY_ARIDITY_INDEX) {
    rows.push({ current: `Kurak iklim: kuraklık indeksi ${fmt(aridity)}`, change: trees ? 'Kuraklığa dayanıklı ağaçlar ve damla sulama' : 'Damla sulama ve malçlama', purpose: 'Su tasarrufu', basis: 'climate', source: 'Open-Meteo / ERA5' });
  }
  const photoOk = analysis.photo?.status === 'ok' && facts ? analysis.photo : null;
  for (const z of photoOk?.candidate_zones ?? []) {
    const uses = z.suggested_uses.map((u) => INTERVENTION_TR[u]!);
    if (uses.length === 0) continue;
    rows.push({ current: clean([z.location_hint, z.description].filter(Boolean).join(': ')), change: uses.map((u) => u.change).join(', '), purpose: [...new Set(uses.map((u) => u.purpose))].join(', '), basis: 'photo', source: photoSrc });
  }
  return { rows, photo, scenario: analysis.scenarios.find((s) => s.valid) ?? null };
}
