import { lotLayout, type XY } from './lotPlan.js';
import { landUsePlants } from './scenarios.js';
import { designScenario, defaultLotTree } from './streetDesign.js';
import { streetPlan } from './streetPlan.js';
import type { Analysis, PlantCandidate, Scenario } from './schemas.js';

/**
 * "Ekolojik karne": one card that sums up what a design gives back to nature: shade, carbon, rain water and pollinators.
 * Every number comes from the drawn geometry, the computed design (tree positions, planted areas), sourced catalog
 * fields (crown width, pollinator) and the measured climate (annual precipitation). The only outside coefficients are
 * the published per-canopy-area carbon densities below; they are U.S. urban averages, so every carbon figure is labelled
 * as an estimate. Nothing here comes from a language model.
 */

/** Nowak et al. 2013, Environmental Pollution 178: 229–236: U.S. urban tree carbon per m² of tree cover. */
export const CARBON_SOURCE_URL = 'https://research.fs.usda.gov/treesearch/46254';
export const CARBON_SOURCE_TR = 'Nowak vd. 2013, ABD kent ağaçları ortalaması (USDA Orman Servisi)';
export const CARBON_STORAGE_KG_C_PER_M2 = 7.69;
export const CARBON_SEQUESTRATION_KG_C_PER_M2_YR = 0.28;
/** Molar mass ratio CO₂ / C. */
export const CO2_PER_C = 44 / 12;
/** Konijnendijk 2023, Journal of Forestry Research 34: 821–830: the "3-30-300" rule asks 30 % tree canopy per neighbourhood. */
export const CANOPY_TARGET_SOURCE_URL = 'https://link.springer.com/article/10.1007/s11676-022-01523-z';
export const CANOPY_TARGET_SHARE = 0.3;
export const CLIMATE_SOURCE_URL = 'https://open-meteo.com/en/docs/historical-weather-api';

export type EcoRowId = 'shade' | 'carbon' | 'water' | 'pollinator';
/** Qualitative standing of a row; null when there is nothing to grade (no percentage, no score). */
export type EcoLevel = 'good' | 'fair' | 'weak' | null;
export interface EcoSource { label: string; url: string | null }
export interface EcoRow {
  id: EcoRowId;
  label: string;
  /** Main figure for the user; null means "bilinmiyor" (never shown as 0). */
  value: string | null;
  /** One plain sentence: what the figure means. */
  meaning: string;
  /** How it was computed, with the numbers that went in. */
  method: string;
  level: EcoLevel;
  level_text: string | null;
  sources: EcoSource[];
}
export interface EcoNumbers {
  tree_count: number;
  canopy_m2: number | null;
  shade_share: number | null;
  co2_kg_per_year: number | null;
  co2_stored_t: number | null;
  soft_area_m2: number | null;
  rain_m3_per_year: number | null;
  pollinator_plants: number;
  design_plants: number;
}
export interface EcoCard {
  /** What design the card describes. */
  basis: string;
  rows: EcoRow[];
  numbers: EcoNumbers;
  notes: string[];
}

const nf = (v: number, digits = 0): string => {
  const k = 10 ** digits;
  const r = Math.round(v * k) / k;
  return r.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: digits });
};
const pct = (share: number): string => `%${nf(share * 100)}`;
const lower = (s: string): string => s.charAt(0).toLocaleLowerCase('tr') + s.slice(1);
const upper = (s: string): string => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

/** Sampling grid step (m): fine enough for small sites, capped at about 250 000 points for big ones. */
function gridStep(widthM: number, heightM: number): number {
  return Math.max(0.25, Math.sqrt((widthM * heightM) / 250_000));
}

/**
 * Area of the union of equal circles (overlapping crowns counted once), and the part of it inside `inSite`, by a
 * deterministic grid. Also returns the site area measured on the same grid, so the share is consistent.
 */
export function crownUnion(centres: XY[], radiusM: number, bounds: { minX: number; maxX: number; minY: number; maxY: number },
  inSite: (p: XY) => boolean): { canopy_m2: number; canopy_in_site_m2: number; site_m2: number } {
  const minX = Math.min(bounds.minX, ...centres.map((c) => c[0] - radiusM));
  const maxX = Math.max(bounds.maxX, ...centres.map((c) => c[0] + radiusM));
  const minY = Math.min(bounds.minY, ...centres.map((c) => c[1] - radiusM));
  const maxY = Math.max(bounds.maxY, ...centres.map((c) => c[1] + radiusM));
  const step = gridStep(maxX - minX, maxY - minY);
  const r2 = radiusM * radiusM;
  let canopy = 0, canopyIn = 0, site = 0;
  for (let y = minY + step / 2; y < maxY; y += step) {
    for (let x = minX + step / 2; x < maxX; x += step) {
      const p: XY = [x, y];
      const s = inSite(p);
      if (s) site++;
      if (radiusM > 0 && centres.some((c) => (c[0] - x) ** 2 + (c[1] - y) ** 2 <= r2)) {
        canopy++;
        if (s) canopyIn++;
      }
    }
  }
  const cell = step * step;
  return { canopy_m2: canopy * cell, canopy_in_site_m2: canopyIn * cell, site_m2: site * cell };
}

/** Length of [0, L] covered by intervals [x − r, x + r] (crowns along a sidewalk), overlaps counted once. */
export function coveredLength(positionsM: number[], radiusM: number, lengthM: number): number {
  const spans = positionsM.map((x) => [Math.max(0, x - radiusM), Math.min(lengthM, x + radiusM)] as const)
    .filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let total = 0, end = -Infinity;
  for (const [a, b] of spans) {
    if (a > end) { total += b - a; end = b; } else if (b > end) { total += b - end; end = b; }
  }
  return total;
}

function inRing(p: XY, ring: XY[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

const measure = (a: Analysis, key: string): number | null => a.measurements.find((m) => m.key === key)?.value ?? null;

/** Catalog plants a scenario plants (allocations that name a plant), each once. */
function scenarioPlants(analysis: Analysis, s: Scenario | null): PlantCandidate[] {
  if (!s?.valid) return [];
  const ids = [...new Set(s.allocations.filter((x) => x.plant_id && ((x.area_m2 ?? 0) > 0 || (x.count ?? 0) > 0)).map((x) => x.plant_id!))];
  return ids.map((id) => analysis.plant_candidates.find((p) => p.id === id)).filter((p): p is PlantCandidate => !!p);
}

/** Soil and water-permeable surface a scenario creates: each allocation once (planting also counts as permeable). */
const SOFT_IDS = new Set(['planting', 'tree_planting', 'urban_agriculture', 'permeable_paving', 'rain_garden']);
export function softAreaM2(s: Scenario | null): number | null {
  if (!s?.valid) return null;
  return s.allocations.reduce((sum, x) => sum + (SOFT_IDS.has(x.intervention_id) ? x.area_m2 ?? 0 : 0), 0);
}

interface DesignInput {
  basis: string;
  tree: PlantCandidate | null;
  treeCount: number;
  canopy_m2: number | null;
  shade_share: number | null;
  shade_what: string;
  shade_method: string;
  soft_area_m2: number | null;
  soft_what: string;
  rain_meaning: string | null;
  plants: PlantCandidate[];
  notes: string[];
}

function streetInput(analysis: Analysis): DesignInput | null {
  const plan = streetPlan(analysis);
  if (!plan) return null;
  const scenario = plan.fill === 'none' ? null : designScenario(analysis);
  const tree = plan.fill === 'trees' || plan.fill === 'pits_paving'
    ? analysis.plant_candidates.find((p) => p.type === 'tree' && p.name_tr === plan.plant_name) ?? null : null;
  const count = tree ? plan.trees_m.length : 0;
  const width = tree?.mature_width_m ?? null;
  const r = width !== null ? width / 2 : null;
  const plants = [...new Map([...(tree ? [tree] : []), ...scenarioPlants(analysis, scenario)].map((p) => [p.id, p])).values()];
  let canopy: number | null = count === 0 ? 0 : null;
  let share: number | null = count === 0 ? 0 : null;
  if (count > 0 && r !== null) {
    const centres = plan.trees_m.map((x) => [x, 0] as XY);
    canopy = crownUnion(centres, r, { minX: 0, maxX: plan.length_m, minY: -r, maxY: r }, () => false).canopy_m2;
    share = coveredLength(plan.trees_m, r, plan.length_m) / plan.length_m;
  }
  const soft = softAreaM2(scenario);
  return {
    basis: plan.basis, tree, treeCount: count, canopy_m2: canopy, shade_share: share,
    shade_what: `${nf(plan.length_m)} m kaldırımın ağaç gölgesi altında kalan kısmı`,
    shade_method: tree && width !== null
      ? `${count} ağaç × olgun taç genişliği ${nf(width, 2)} m (katalog); kaldırım boyunca taçların kapladığı uzunluk / ${nf(plan.length_m)} m. Taçlar kesişirse bir kez sayılır.`
      : count === 0 ? 'Bu tasarımda ağaç yok.' : 'Ağacın olgun taç genişliği katalogda yok.',
    soft_area_m2: soft,
    soft_what: 'yeşil şerit ve su geçiren zemin',
    rain_meaning: null,
    plants,
    notes: [],
  };
}

function lotInput(analysis: Analysis): DesignInput | null {
  const landUse = analysis.params.land_use;
  const siteArea = measure(analysis, 'site_area');
  const candidate = measure(analysis, 'candidate_area');
  if (landUse === 'trees') {
    const pick = defaultLotTree(analysis);
    const layout = pick ? lotLayout(analysis, pick.tree.spacing_m) : null;
    const width = pick?.tree.mature_width_m ?? null;
    let canopy: number | null = null, share: number | null = null;
    if (pick && layout && width !== null) {
      const r = width / 2;
      const u = crownUnion(layout.trees, r, { minX: 0, maxX: layout.width_m, minY: 0, maxY: layout.height_m },
        (p) => inRing(p, layout.outline) && !layout.holes.some((h) => inRing(p, h)));
      canopy = u.canopy_m2;
      share = u.site_m2 > 0 ? u.canopy_in_site_m2 / u.site_m2 : null;
    }
    return {
      basis: pick ? `Ağaçlandırma planı: ${pick.count} ağaç, ${lower(pick.tree.name_tr)}` : 'Ağaçlandırma (bu alana sığan ağaç bulunamadı)',
      tree: pick?.tree ?? null, treeCount: pick?.count ?? 0, canopy_m2: pick ? canopy : 0, shade_share: pick ? share : 0,
      shade_what: 'alanın ağaç tacı altında kalan kısmı',
      shade_method: pick && width !== null
        ? `${pick.count} ağaç planlanan yerlerinde × olgun taç genişliği ${nf(width, 2)} m (katalog); taçların alan içine düşen kısmı / dikilebilir alan. Taçlar kesişirse bir kez sayılır.`
        : pick ? 'Ağacın olgun taç genişliği katalogda yok.' : 'Bu alana sığan ağaç yok.',
      soft_area_m2: candidate,
      soft_what: 'dikilebilir toprak alan',
      rain_meaning: null,
      plants: pick ? [pick.tree] : [],
      notes: [],
    };
  }
  if (landUse === 'agriculture') {
    const greenhouse = analysis.params.farming === 'greenhouse';
    const crops = landUsePlants('agriculture', null, analysis.plant_candidates, analysis.params.farming).filter((p) => p.fit !== 'excluded');
    return {
      basis: greenhouse ? 'Sera tarımı' : 'Açık tarla tarımı',
      tree: null, treeCount: 0, canopy_m2: 0, shade_share: 0,
      shade_what: 'alanın ağaç tacı altında kalan kısmı',
      shade_method: 'Tarım planında ağaç yok; sebzeler kalıcı gölge vermez.',
      soft_area_m2: candidate,
      soft_what: greenhouse ? 'sera çatısı (seranın dikilebilir alanın tamamını kapladığı varsayıldı)' : 'ekilebilir toprak alan',
      rain_meaning: greenhouse ? 'Sera çatısına bir yılda düşen yağmur. Bir depoda toplanırsa sulamada kullanılabilir; buharlaşma ve taşma kaybı düşülmedi, üst sınırdır.' : null,
      plants: crops,
      notes: ['Tek yıllık sebzeler ağaç gibi yıllarca karbon depolamaz; karbon yalnız ağaçlar için hesaplandı.'],
    };
  }
  // A lot without a chosen land use: follow the scenario engine (tree count without positions).
  const scenario = designScenario(analysis);
  const trees = scenario?.valid ? scenario.allocations.find((x) => x.intervention_id === 'tree_planting' && (x.count ?? 0) > 0) ?? null : null;
  const tree = trees?.plant_id ? analysis.plant_candidates.find((p) => p.id === trees.plant_id) ?? null : null;
  const count = trees?.count ?? 0;
  const width = tree?.mature_width_m ?? null;
  const sum = count > 0 && width !== null ? count * Math.PI * (width / 2) ** 2 : count === 0 ? 0 : null;
  const canopy = sum !== null && siteArea !== null ? Math.min(sum, siteArea) : sum;
  return {
    basis: scenario?.valid ? 'Önerilen seçenek' : 'Geçerli seçenek yok',
    tree, treeCount: count, canopy_m2: canopy,
    shade_share: canopy !== null && siteArea ? Math.min(1, canopy / siteArea) : null,
    shade_what: 'alanın ağaç tacı altında kalan kısmı',
    shade_method: count > 0 && width !== null ? `${count} ağaç × olgun taç alanı (taç genişliği ${nf(width, 2)} m, katalog) / alan; ağaç yerleri bilinmediği için taçların kesişmediği varsayıldı (üst sınır).` : 'Bu seçenekte ağaç yok.',
    soft_area_m2: softAreaM2(scenario),
    soft_what: 'yeşil alan ve su geçiren zemin',
    rain_meaning: null,
    plants: scenarioPlants(analysis, scenario),
    notes: [],
  };
}

function shadeLevel(share: number | null): { level: EcoLevel; text: string | null } {
  if (share === null) return { level: null, text: null };
  if (share >= CANOPY_TARGET_SHARE) return { level: 'good', text: '3-30-300 kuralındaki %30 ağaç örtüsü hedefini karşılıyor' };
  if (share >= CANOPY_TARGET_SHARE / 2) return { level: 'fair', text: '%30 hedefinin altında, yarısının üstünde' };
  return { level: 'weak', text: '%30 hedefinin yarısından az' };
}

/** The ecological report card of the design the result page shows; null when there is no design to describe. */
export function ecoCard(analysis: Analysis): EcoCard | null {
  const d = analysis.mode === 'corridor' ? streetInput(analysis) : lotInput(analysis);
  if (!d) return null;
  const catalogSource: EcoSource = { label: 'Bitki kataloğu (olgun taç genişliği, kaynaklı)', url: null };
  const shade = shadeLevel(d.shade_share);
  const rows: EcoRow[] = [];

  rows.push({
    id: 'shade', label: 'Gölge',
    value: d.shade_share === null ? null : pct(d.shade_share),
    meaning: d.shade_share === null ? 'Ağaç tacı genişliği bilinmediği için gölge hesaplanamadı.' : `${upper(d.shade_what)}, ağaçlar olgunlaştığında.`,
    method: d.shade_method,
    level: shade.level, level_text: shade.text,
    sources: [catalogSource, { label: '3-30-300 kuralı (Konijnendijk 2023)', url: CANOPY_TARGET_SOURCE_URL }],
  });

  const seq = d.canopy_m2 === null ? null : d.canopy_m2 * CARBON_SEQUESTRATION_KG_C_PER_M2_YR * CO2_PER_C;
  const stored = d.canopy_m2 === null ? null : (d.canopy_m2 * CARBON_STORAGE_KG_C_PER_M2 * CO2_PER_C) / 1000;
  rows.push({
    id: 'carbon', label: 'Karbon',
    value: seq === null ? null : d.treeCount === 0 ? 'Ağaç yok' : `Yılda ~${nf(seq)} kg CO₂`,
    meaning: seq === null ? 'Taç alanı bilinmediği için karbon hesaplanamadı.'
      : d.treeCount === 0 ? 'Bu tasarımda karbonu yıllarca depolayacak ağaç yok.'
        : `Ağaçlar olgunlaştığında yılda tutacakları karbondioksit; gövde ve köklerde toplam ~${nf(stored!, 1)} ton CO₂ depolanır. Tahmindir.`,
    method: d.canopy_m2 === null || d.treeCount === 0 ? 'Karbon, ağaç tacı alanı × birim alan katsayısı ile hesaplanır.'
      : `Taç alanı ${nf(d.canopy_m2)} m² × ${nf(CARBON_SEQUESTRATION_KG_C_PER_M2_YR, 2)} kg C/m²·yıl (depolama ${nf(CARBON_STORAGE_KG_C_PER_M2, 2)} kg C/m²) × 44/12 (C → CO₂). Katsayılar ABD kent ortalamasıdır, Türkiye için doğrulanmadı; tür, yaş ve bakım sonucu değiştirir.`,
    level: null, level_text: null,
    sources: [catalogSource, { label: CARBON_SOURCE_TR, url: CARBON_SOURCE_URL }],
  });

  const precip = analysis.climate?.annual_precip_mm ?? null;
  const rain = precip !== null && d.soft_area_m2 !== null ? (precip * d.soft_area_m2) / 1000 : null;
  rows.push({
    id: 'water', label: 'Yağmur suyu',
    value: rain === null ? null : `Yılda ~${nf(rain)} m³`,
    meaning: rain === null
      ? (precip === null ? 'Yıllık yağış verisi alınamadığı için hesaplanamadı.' : 'Yeşil ve su geçiren alan bilinmediği için hesaplanamadı.')
      : d.rain_meaning ?? `${upper(d.soft_what)} üzerine bir yılda düşen ve kanalizasyona gitmek yerine toprağa geçebilecek yağmur. Buharlaşma ve yüzey akışı düşülmedi; üst sınırdır.`,
    method: rain === null ? 'Yıllık yağış (mm, iklim verisi) × yeşil ve su geçiren alan (m²) / 1000.'
      : `Yıllık yağış ${nf(precip!)} mm (Open-Meteo / ERA5) × ${d.soft_what} ${nf(d.soft_area_m2!)} m² / 1000.`,
    level: null, level_text: null,
    sources: [...(precip !== null ? [{ label: 'Open-Meteo / ERA5 yıllık yağış (CC BY 4.0)', url: CLIMATE_SOURCE_URL }] : []), { label: 'Çizimden ölçülen alan (Turf.js)', url: null }],
  });

  const poll = d.plants.filter((p) => p.pollinator === 'yes');
  const unknown = d.plants.filter((p) => p.pollinator !== 'yes');
  const pollLevel: EcoLevel = d.plants.length === 0 ? null : poll.length === 0 ? 'weak' : poll.length === d.plants.length ? 'good' : 'fair';
  rows.push({
    id: 'pollinator', label: 'Tozlaşma desteği',
    value: d.plants.length === 0 ? null : `${poll.length} / ${d.plants.length} bitki`,
    meaning: d.plants.length === 0 ? 'Tasarımda bitki seçilmediği için değerlendirilemedi.'
      : poll.length > 0 ? `Arı, kelebek veya diğer tozlayıcıları çektiği kaynakta yazan bitkiler: ${poll.map((p) => lower(p.name_tr)).join(', ')}.`
        : 'Tasarımdaki bitkilerin tozlayıcıları çektiğine dair kaynakta bilgi yok.',
    method: `Kataloğun "tozlayıcı" alanı: bitkinin kaynak sayfasında (Missouri Botanical Garden, NC State Extension) "Attracts" satırı arı, kelebek veya tozlayıcı sayıyorsa evet.${unknown.length > 0 ? ` Kaynakta bilgi olmayanlar: ${unknown.map((p) => lower(p.name_tr)).join(', ')} (bu "çekmez" demek değildir).` : ''}`,
    level: pollLevel,
    level_text: pollLevel === 'good' ? 'Tüm bitkiler tozlayıcı dostu' : pollLevel === 'fair' ? 'Bitkilerin bir kısmı tozlayıcı dostu' : pollLevel === 'weak' ? 'Tozlayıcı dostu bitki eklenebilir' : null,
    sources: [{ label: 'Bitki kataloğu (tozlayıcı alanı, kaynaklı)', url: null }],
  });

  return {
    basis: d.basis,
    rows,
    numbers: {
      tree_count: d.treeCount,
      canopy_m2: d.canopy_m2 === null ? null : Math.round(d.canopy_m2),
      shade_share: d.shade_share === null ? null : Math.round(d.shade_share * 1000) / 1000,
      co2_kg_per_year: seq === null ? null : Math.round(seq),
      co2_stored_t: stored === null ? null : Math.round(stored * 10) / 10,
      soft_area_m2: d.soft_area_m2 === null ? null : Math.round(d.soft_area_m2),
      rain_m3_per_year: rain === null ? null : Math.round(rain),
      pollinator_plants: poll.length,
      design_plants: d.plants.length,
    },
    notes: [
      'Değerler tahmindir: çizilen geometri, hesaplanan tasarım, kaynaklı bitki kataloğu ve ölçülmüş iklim verisinden deterministik olarak türetildi; yapay zekâ sayı üretmedi.',
      ...d.notes,
    ],
  };
}
