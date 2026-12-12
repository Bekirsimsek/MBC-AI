import { biggestTreeFitting } from './designDecisions.js';
import { freeSegments, plantingCount } from './geometry.js';
import { photoFacts } from './photoFacts.js';
import { DRY_ARIDITY_INDEX } from './plants.js';
import { GOAL_TR } from './scenarios.js';
import { assessSidewalk, STREET_USE_TR, TREE_STRIP_MIN_M } from './sidewalkStandard.js';

const REGULATION_SHORT_TR = 'Kaldırım yönetmeliği (RG 7.11.2023)';
import type { Analysis, Scenario } from './schemas.js';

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
const clean = (s: string): string => s.trim().replace(/\.$/, '');

/** The scenario the design follows: the chosen goal if valid, else the first valid one, else the first one. */
export function designScenario(analysis: Analysis): Scenario | null {
  const list = analysis.scenarios;
  return list.find((s) => s.valid && s.goal === analysis.goal) ?? list.find((s) => s.valid) ?? list[0] ?? null;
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
  const tree = biggestTreeFitting(analysis.plant_candidates, TREE_STRIP_MIN_M);
  if (length === null || !tree) return null;
  const count = plantingCount(freeSegments(length, analysis.geometry?.excluded_intervals ?? []), analysis.params.end_clearance_m, tree.spacing_m);
  return count === null ? null : `Kaldırım yönetmeliğe göre yenilenirse ${count} gölge ağacı, ${plantName(analysis, tree.id)}`;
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
  if (s.meets_minimum === 'no' || s.accessible === 'no') {
    rows.push({ current: `En dar kaldırım ${fmt(s.sidewalk_min_m ?? 0)} m`, change: `Kaldırımı en az ${fmt(s.required.total_m)} m'ye genişletme`, purpose: 'Yönetmeliğe uygunluk ve engelli erişimi', basis: 'regulation', source: REGULATION_SHORT_TR });
  }
  // Climate: heat → shade trees.
  const hot = analysis.climate?.hot_days_over_30_per_year ?? null;
  if (hot !== null && hot > 0) {
    const change = trees
      ? `Gölge ağaçları: ${trees.count} ağaç${plantName(analysis, trees.plant_id) ? `, ${plantName(analysis, trees.plant_id)}` : ''}${goalNote}`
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
