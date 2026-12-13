/**
 * Sidewalk rules from "Yaya Yolları ve Kaldırımların Tasarım Kuralları Hakkında Yönetmelik"
 * (Çevre, Şehircilik ve İklim Değişikliği Bakanlığı; Resmî Gazete 7.11.2023, sayı 32362; yürürlük 1.7.2024).
 * Applies to new or renewed sidewalks in areas with an implementation zoning plan (md. 1, 19).
 * Deterministic: no network, no randomness.
 */
import type { DesignParams, Measurement, StreetUse } from './schemas.js';

export const SIDEWALK_REGULATION_SOURCE =
  'Yaya Yolları ve Kaldırımların Tasarım Kuralları Hakkında Yönetmelik (Resmî Gazete 7.11.2023, sayı 32362)';

export interface SidewalkBands {
  /** Mülkiyet etki şeridi: building-side band for entrances. */
  property_m: number;
  /** Kaldırım net yürüme alanı: obstacle-free walking band. */
  net_walk_m: number;
  /** Yaya emniyet şeridi: road-side band for trees, plants and street furniture. */
  safety_m: number;
  total_m: number;
}

/**
 * Minimum band widths (m) by zoning use and plan road width (≤ 30 m / > 30 m).
 * Source: "Şehir İçi Caddelerde Kullanım Amacına Göre Asgari Kaldırım Genişlikleri (TS 12576'ya göre düzenlenmiştir)",
 * Tablo 1 in Aladağ & Durgun Şahin, ICCAUA Proceedings 8 (2025) 749–763. The regulation sets the widths with Ek-2 Tablo-1
 * (md. 5(2)–(3)). The residential row (0,25 + 1,5 + 0,5 = 2,25 m) matches the regulation's published minimums
 * (net walking area ≥ 1,5 m, total ≥ 2,25 m, safety strip ≥ 0,5 m).
 * TODO(kaynak): other rows not yet compared with the official annex (resmigazete.gov.tr/eskiler/2023/11/20231107-1-1.pdf).
 */
export const SIDEWALK_MINIMUMS: Record<StreetUse, { narrow: SidewalkBands; wide: SidewalkBands }> = {
  residential: { narrow: b(0.25, 1.5, 0.5), wide: b(0.25, 1.5, 0.5) },
  mixed_commercial: { narrow: b(0.5, 2.0, 0.5), wide: b(0.5, 2.5, 0.5) },
  industrial: { narrow: b(0.5, 1.5, 0.5), wide: b(0.5, 1.5, 0.5) },
  central_business: { narrow: b(0.5, 2.0, 1.0), wide: b(0.5, 3.0, 1.2) },
  public_services: { narrow: b(0.5, 2.5, 1.0), wide: b(0.5, 3.0, 1.0) },
};
function b(property_m: number, net_walk_m: number, safety_m: number): SidewalkBands {
  return { property_m, net_walk_m, safety_m, total_m: round2(property_m + net_walk_m + safety_m) };
}

/** md. 5(4): where the plan road is under 8 m, the other side's sidewalk may be 1.25 m (net 1.0 m, safety 0.25 m). */
export const NARROW_ROAD_LIMIT_M = 8;
export const NARROW_ROAD_OTHER_SIDE: SidewalkBands = { property_m: 0, net_walk_m: 1.0, safety_m: 0.25, total_m: 1.25 };
/** md. 8(2) and 10(2): trees need a soil strip at least 100 cm wide (tree pit at least 100 × 100 cm). */
export const TREE_STRIP_MIN_M = 1.0;
/** Regulation art. 10: a tree pit is at least 100 × 100 cm of open soil. */
export const TREE_PIT_MIN_M = 1.0;
/**
 * End clearance for a tree: the tree stands at the pit's centre, so the gap to an obstacle or a street end must be at
 * least half a pit, or the pit itself would reach into the obstacle. Larger user clearances are kept.
 */
export function treeClearanceM(endClearanceM: number): number {
  return Math.max(endClearanceM, TREE_PIT_MIN_M / 2);
}
/** md. 4(14): a safety strip wider than 50 cm is planted on at least half its width. */
export const PLANTED_SAFETY_STRIP_MIN_M = 0.5;
/** md. 5 (and the Ministry's announcement): even on the narrowest street the net walking area is at least 1.5 m. Used as the wheelchair threshold. */
export const WHEELCHAIR_CLEAR_MIN_M = 1.5;
/** Plan road width above which the table's wider row applies (Ek-2 Tablo-1). */
export const WIDE_ROAD_M = 30;

/** Uses whose table row is confirmed by the regulation's published minimums; the rest come from the TS 12576 table above. */
export const VERIFIED_STREET_USES: readonly StreetUse[] = ['residential'];

export const STREET_USE_TR: Record<StreetUse, string> = {
  residential: 'Konut bölgesi',
  mixed_commercial: 'Karma / ticari / turizm',
  industrial: 'Sanayi, depolama, lojistik',
  central_business: 'Şehir merkezi (merkezi iş alanı)',
  public_services: 'Okul, hastane, kamu hizmet alanı',
};

export type PlantingFit = 'trees' | 'low_planting' | 'none';
export type SidewalkCheck = 'yes' | 'no' | 'unknown';

export interface SidewalkAssessment {
  use: StreetUse;
  road_width_m: number | null;
  sidewalk_min_m: number | null;
  /** Regulation minimum bands for this street. */
  required: SidewalkBands;
  /** Width a sidewalk needs to also hold a tree strip (property + net walk + 1 m soil strip). */
  with_trees_m: number;
  /** Legal minimum total, or null when unknown. True if the measured narrowest width meets it. */
  meets_minimum: SidewalkCheck;
  /** Wheelchair access: the net walking band can stay at its minimum width at the narrowest point. */
  accessible: SidewalkCheck;
  /** Room left on the road side after the building band and the net walking band. */
  planting_strip_m: number | null;
  planting: PlantingFit | null;
  /** Plain Turkish explanations, in reading order. */
  notes: string[];
  /** Road context: what two compliant sidewalks take from the measured road width. */
  road_notes: string[];
}

const fmt = (v: number): string => String(round2(v)).replace('.', ',');
function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function sidewalkRequirement(use: StreetUse, roadWidth: number | null): SidewalkBands {
  const row = SIDEWALK_MINIMUMS[use];
  return roadWidth !== null && roadWidth > WIDE_ROAD_M ? row.wide : row.narrow;
}

/** Regulation check of a street's sidewalk: minimum width, wheelchair access and room for planting. */
export function assessSidewalk(measurements: Measurement[], params: Pick<DesignParams, 'street_use'>): SidewalkAssessment {
  const value = (key: Measurement['key']) => measurements.find((m) => m.key === key)?.value ?? null;
  const use = params.street_use;
  const road = value('road_width');
  const narrow = value('sidewalk_width_min');
  const required = sidewalkRequirement(use, road);
  const withTrees = round2(Math.max(required.total_m, required.property_m + required.net_walk_m + TREE_STRIP_MIN_M));
  const notes: string[] = [];
  const roadNotes: string[] = [];

  if (road !== null) {
    const both = required.total_m * 2;
    roadNotes.push(`Yol binadan binaya ${fmt(road)} m. İki yanda yönetmeliğe uygun kaldırım için ${fmt(both)} m gerekir; taşıt yoluna ${fmt(Math.max(0, road - both))} m kalır.`);
    if (road < NARROW_ROAD_LIMIT_M) {
      roadNotes.push(`Yol ${NARROW_ROAD_LIMIT_M} m'den dar: yönetmelik bir taraftaki kaldırımın ${fmt(NARROW_ROAD_OTHER_SIDE.total_m)} m'ye (en az ${fmt(NARROW_ROAD_OTHER_SIDE.net_walk_m)} m yürüme alanı) inmesine izin verir.`);
    }
    if (road - both <= 0) roadNotes.push('Bu genişlikte iki yana tam kaldırım sığmıyor; tek taraflı kaldırım veya yaya öncelikli (paylaşımlı) sokak düşünülebilir.');
  }

  if (narrow === null) {
    notes.push(`Bu sokakta kaldırım en az ${fmt(required.total_m)} m olmalı: binaya bitişik ${fmt(required.property_m)} m giriş payı, ${fmt(required.net_walk_m)} m engelsiz yürüme alanı ve yol tarafında ${fmt(required.safety_m)} m ağaç, bitki ve donatı şeridi. Ağaçlı bir kaldırım için en az ${fmt(withTrees)} m gerekir. Bugünkü kaldırımı karşılaştırmak isterseniz çizimde enine çizebilirsiniz.`);
    return { use, road_width_m: road, sidewalk_min_m: null, required, with_trees_m: withTrees, meets_minimum: 'unknown', accessible: 'unknown', planting_strip_m: null, planting: null, notes, road_notes: roadNotes };
  }

  const meets = narrow + 1e-9 >= required.total_m ? 'yes' : 'no';
  const accessible = narrow + 1e-9 >= WHEELCHAIR_CLEAR_MIN_M ? 'yes' : 'no';
  const strip = round2(Math.max(0, narrow - required.property_m - required.net_walk_m));
  // md. 3(m): plants belong in the safety strip; it needs at least the table's safety width to exist at all.
  const planting: PlantingFit = strip + 1e-9 >= TREE_STRIP_MIN_M ? 'trees' : strip + 1e-9 >= required.safety_m ? 'low_planting' : 'none';

  notes.push(meets === 'yes'
    ? `Kaldırımın en dar yeri ${fmt(narrow)} m; bu sokak için yönetmeliğin istediği en az ${fmt(required.total_m)} m sağlanıyor.`
    : `Kaldırımın en dar yeri ${fmt(narrow)} m; bu sokak için yönetmelik en az ${fmt(required.total_m)} m istiyor (${fmt(required.total_m - narrow)} m eksik).`);
  notes.push(accessible === 'yes'
    ? `En dar yer ${fmt(narrow)} m; tekerlekli sandalye ve bebek arabası için gereken ${fmt(WHEELCHAIR_CLEAR_MIN_M)} m engelsiz geçiş sağlanabilir. Direk, tabela, park etmiş araç bu genişliği daraltmamalı.`
    : `Kaldırımın tamamı boş olsa bile en dar yer ${fmt(narrow)} m; tekerlekli sandalye için en az ${fmt(WHEELCHAIR_CLEAR_MIN_M)} m engelsiz geçiş gerekir. Bu kaldırım engelli erişimine uygun değil.`);
  if (planting === 'trees') notes.push(`Yürüme alanı korunarak yol tarafında ${fmt(strip)} m'lik şerit kalıyor; en az 1 m toprak şerit istendiği için ağaçlı yeşil koridor yapılabilir.`);
  else if (planting === 'low_planting') notes.push(`Yol tarafında ${fmt(strip)} m kalıyor; ağaç için en az 1 m gerekir, bu yüzden yalnız çalı, çim veya yer örtücü gibi alçak bitkiler uygun.`);
  else notes.push(`Yürüme alanı korunduğunda yol tarafında ${fmt(strip)} m kalıyor; yönetmeliğin bitki ve donatı için istediği en az ${fmt(required.safety_m)} m'lik şerit yok. Bu kaldırıma bitki önerilmez.`);

  return { use, road_width_m: road, sidewalk_min_m: narrow, required, with_trees_m: withTrees, meets_minimum: meets, accessible, planting_strip_m: strip, planting, notes, road_notes: roadNotes };
}

/** Design params that make the scenario engine keep the regulation's building band and net walking band. */
export function regulationParams(use: StreetUse, roadWidth: number | null): Pick<DesignParams, 'pedestrian_clear_m' | 'buffer_m'> {
  const r = sidewalkRequirement(use, roadWidth);
  return { pedestrian_clear_m: r.net_walk_m, buffer_m: r.property_m };
}

/** What a map point tells about the street's zoning use, from OpenStreetMap tags (Nominatim reverse result). */
export interface StreetUseGuess {
  use: StreetUse | null;
  /** Plain Turkish evidence, e.g. "Tıkladığınız yerin yakınında okul var." Null when nothing was found. */
  evidence: string | null;
}

const PUBLIC_TR: Record<string, string> = {
  school: 'okul', kindergarten: 'anaokulu', college: 'yüksekokul', university: 'üniversite', hospital: 'hastane',
  clinic: 'sağlık merkezi', doctors: 'sağlık merkezi', townhall: 'belediye binası', courthouse: 'adliye',
  police: 'karakol', library: 'kütüphane', community_centre: 'kültür merkezi', social_facility: 'sosyal hizmet binası',
};
const COMMERCIAL_AMENITY_TR: Record<string, string> = {
  restaurant: 'restoran', cafe: 'kafe', bank: 'banka', pharmacy: 'eczane', fast_food: 'büfe', marketplace: 'pazar yeri', bar: 'bar',
};
const RESIDENTIAL_TR: Record<string, string> = {
  residential: 'konut', apartments: 'apartman', house: 'ev', detached: 'müstakil ev', living_street: 'yaşam sokağı',
};

/**
 * Deterministic guess of the street's use from one Nominatim reverse result (category, type, address keys).
 * Never guesses "central_business": the map alone cannot tell a city centre from a busy commercial street.
 */
export function guessStreetUse(category: string | null | undefined, type: string | null | undefined, address: Record<string, unknown> | null | undefined): StreetUseGuess {
  const cat = category ?? '';
  const t = type ?? '';
  const has = (key: string) => typeof address?.[key] === 'string' && (address[key] as string).trim() !== '';
  if (cat === 'landuse' && t === 'industrial' || has('industrial') || (cat === 'building' && (t === 'industrial' || t === 'warehouse'))) {
    return { use: 'industrial', evidence: 'Tıkladığınız yer haritada sanayi alanı olarak işaretli.' };
  }
  if (cat === 'amenity' && PUBLIC_TR[t]) return { use: 'public_services', evidence: `Tıkladığınız yerde ${PUBLIC_TR[t]} var.` };
  if (cat === 'building' && PUBLIC_TR[t]) return { use: 'public_services', evidence: `Tıkladığınız yerde ${PUBLIC_TR[t]} binası var.` };
  if (cat === 'shop') return { use: 'mixed_commercial', evidence: 'Tıkladığınız yerde dükkân var.' };
  if (cat === 'amenity' && COMMERCIAL_AMENITY_TR[t]) return { use: 'mixed_commercial', evidence: `Tıkladığınız yerde ${COMMERCIAL_AMENITY_TR[t]} var.` };
  if (cat === 'tourism' && (t === 'hotel' || t === 'hostel' || t === 'guest_house')) return { use: 'mixed_commercial', evidence: 'Tıkladığınız yerde otel var.' };
  if (has('commercial') || has('retail') || (cat === 'landuse' && (t === 'commercial' || t === 'retail'))) {
    return { use: 'mixed_commercial', evidence: 'Tıkladığınız yer haritada ticaret alanı olarak işaretli.' };
  }
  if ((cat === 'building' || cat === 'highway' || cat === 'landuse') && RESIDENTIAL_TR[t]) {
    return { use: 'residential', evidence: `Tıkladığınız yer haritada ${RESIDENTIAL_TR[t]} olarak işaretli.` };
  }
  if (has('residential')) return { use: 'residential', evidence: 'Tıkladığınız yer haritada konut alanında.' };
  return { use: null, evidence: null };
}
