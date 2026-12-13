import { defaultLotTree, designScenario } from './streetDesign.js';
import { streetPlan } from './streetPlan.js';
import type { Analysis, Scenario } from './schemas.js';

/**
 * Approximate cost and the first three years of care for a design. Quantities come from the same engines that draw the
 * plan (streetPlan, lotLayout via defaultLotTree, the design scenario); unit prices are sourced reference values or
 * null. A null price is never guessed: the screen asks the municipality to enter its own tender price instead.
 */

export type CostItemId =
  | 'tree_sapling'
  | 'tree_planting_work'
  | 'planting_area'
  | 'rain_garden'
  | 'permeable_paving'
  | 'urban_agriculture'
  | 'irrigation_water';

export type CostUnit = 'adet' | 'm2' | 'm3';

export interface UnitPrice {
  /** Turkish lira per unit, VAT excluded; null when no source was found. */
  price_try: number | null;
  /** What exactly the price is for, as the source lists it. */
  basis_tr: string | null;
  source_url: string | null;
}

export const OGM_CATALOG_2026_URL = 'https://www.ogm.gov.tr/elazigobm/fidan-satis-katalogu';

/**
 * Reference unit prices (2026, VAT excluded).
 * tree_sapling: OGM Elazığ Orman Bölge Müdürlüğü 2026 fidan satış kataloğu, ürün No:43 — saksılı, boy 2,00–2,50 m,
 * gövde çevresi 6–8 cm, "Bahçe • Park • Yol Ağaçlandırmaları İçin İdeal", 686 ₺ + KDV. It is the catalog's only
 * street-size ornamental tree whose size and price are listed together, so it stands for every ornamental street tree;
 * species prices differ.
 */
// TODO(kaynak): planting labour (ÇŞB/OGM 2026 birim fiyat "1000 Fidan Dikimi"), shrub/ground-cover planting per m²,
// rain garden and permeable paving per m², fruit-tree saplings, urban agriculture set-up and the local water tariff
// have no machine-checked source yet; they stay null and the screen asks for the municipality's own price.
export const UNIT_PRICES: Record<CostItemId, UnitPrice> = {
  tree_sapling: {
    price_try: 686,
    basis_tr: 'OGM 2026 fidan satış kataloğu (Elazığ OBM), No:43: saksılı yol/park ağacı fidanı, boy 2,00–2,50 m, gövde çevresi 6–8 cm',
    source_url: OGM_CATALOG_2026_URL,
  },
  tree_planting_work: { price_try: null, basis_tr: null, source_url: null },
  planting_area: { price_try: null, basis_tr: null, source_url: null },
  rain_garden: { price_try: null, basis_tr: null, source_url: null },
  permeable_paving: { price_try: null, basis_tr: null, source_url: null },
  urban_agriculture: { price_try: null, basis_tr: null, source_url: null },
  irrigation_water: { price_try: null, basis_tr: null, source_url: null },
};

/**
 * General reference prices used only when the user presses "Tahmini doldur". Each is an official unit price for the
 * closest published work item, with its date; none is for exactly this work, so each carries a caveat and the
 * screen labels the line "Tahmin". Items with no general source (rain garden, urban agriculture) stay null.
 */
export interface EstimatePrice {
  price_try: number;
  basis_tr: string;
  caveat_tr: string;
  source_url: string;
}
export const ESTIMATE_PRICES: Partial<Record<CostItemId, EstimatePrice>> = {
  // İller Bankası poz 43.695.1011 "Fidan dikilmesi (fidan bedeli hariç)", 01.01.2024: 77.347,50 TL / 1000 adet.
  tree_planting_work: {
    price_try: 77.35,
    basis_tr: 'İller Bankası poz 43.695.1011, fidan dikilmesi (fidan bedeli hariç), 2024: 77.347,50 ₺ / 1000 adet',
    caveat_tr: '40 cm çaplı çukur için; büyük sokak fidanında ve 2026 fiyatlarında daha yüksek olur',
    source_url: 'https://www.birimfiyat.net/43.695.1011-fidan-dikilmesi-fidan-bedeli-haric',
  },
  // İller Bankası poz 43.695.1001 "Çim ve çiçek ekimi (çim tohumu bedeli dahil, çiçek bedeli hariç)", 01.01.2024: 35.264,66 TL / dekar.
  planting_area: {
    price_try: 35.26,
    basis_tr: 'İller Bankası poz 43.695.1001, çim ve çiçek ekimi, 2024: 35.264,66 ₺ / dekar',
    caveat_tr: 'alt sınır: çalı ve yer örtücü fidanları bu fiyata dahil değil',
    source_url: 'https://www.birimfiyat.net/43.695.1001-cim-ve-cicek-ekimi-cim-tohumu-bedeli-dahil-cicek-bedeli-haric',
  },
  // ÇŞB poz 15.435.1004, 6 cm beton parke taşı ile döşeme kaplaması, 01.12.2025: 772,86 TL/m².
  permeable_paving: {
    price_try: 772.86,
    basis_tr: 'ÇŞB poz 15.435.1004, 6 cm beton parke kaplama, Aralık 2025: 772,86 ₺/m²',
    caveat_tr: 'alt sınır: su geçiren (geçirimli) parke ve alt katmanı genelde daha pahalıdır',
    source_url: 'https://www.birimfiyat.net/15.435.1004-6-cm-yuksekliginde-normal-cimentolu-buhar-kurlu-beton-parke-tasi-ile-doseme-kaplamasi-yapilmasi-her-ebat-renk-ve-desende',
  },
  // İSKİ 2026 konut tarifesi, 0–15 m³ kademesi, Kasım 2026: su bedeli 44,63 TL/m³ (KDV hariç, atık su hariç).
  irrigation_water: {
    price_try: 44.63,
    basis_tr: 'İSKİ konut tarifesi 0–15 m³, Kasım 2026: su bedeli 44,63 ₺/m³ (atık su hariç)',
    caveat_tr: 'İstanbul konut tarifesi; belediyenin kendi kuyusu veya arıtılmış su kullanılırsa farklıdır',
    source_url: 'https://www.endeks24.com/istanbul-da-suya-her-ay-zam-2027-de-de-surecek-tavan-yuzde-2',
  },
};

export const COST_ITEM_TR: Record<CostItemId, string> = {
  tree_sapling: 'Ağaç fidanı',
  tree_planting_work: 'Ağaç dikimi işçiliği (çukur, dikim, herek, can suyu)',
  planting_area: 'Bitkilendirme (çalı, yer örtücü)',
  rain_garden: 'Yağmur bahçesi',
  permeable_paving: 'Su geçiren kaplama',
  urban_agriculture: 'Kent tarımı alanı hazırlığı',
  irrigation_water: 'Sulama suyu (1. yıl, ağaçlar)',
};

export const UNIT_TR: Record<CostUnit, string> = { adet: 'adet', m2: 'm²', m3: 'm³' };

// ---------- Care schedule (sources: municipal and university young-tree guides) ----------

export const FREMONT_YOUNG_TREE_URL = 'https://www.fremont.gov/government/departments/young-tree-care-guide';
export const UMN_WATERING_URL = 'https://extension.umn.edu/planting-and-growing-guides/watering-newly-planted-trees-and-shrubs';
export const CSU_NEW_TREE_URL = 'https://extension.colostate.edu/resource/care-of-recently-planted-trees/';
export const ILLINOIS_NEW_TREE_URL = 'https://extension.illinois.edu/blogs/good-growing/2025-04-25-ensuring-survival-newly-planted-trees-essential-care-tips-first-three';

const LITRES_PER_US_GALLON = 3.785411784;
/** City of Fremont young tree guide: 10 gallons per watering in year 1, 20 gallons per watering in years 3–5. */
export const WATER_PER_TREE_L = { year1: round1(10 * LITRES_PER_US_GALLON), year3: round1(20 * LITRES_PER_US_GALLON) };
/**
 * Year-1 waterings per tree from the Fremont guide: days 1–3 every day (3), the rest of the first month once a week
 * (3 more weeks), months 2–12 every other week (48 weeks / 2 = 24). Waterings are skipped when rain has soaked the
 * ground, so this is an upper bound.
 */
export const YEAR1_WATERINGS = 3 + 3 + 24;

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export interface CareTask {
  year: 1 | 2 | 3;
  when_tr: string;
  task_tr: string;
  source_url: string;
}

const L = (v: number) => String(Math.round(v)).replace('.', ',');

/** First three years of care for newly planted trees (and shrubs, which follow the same early rhythm). */
export const TREE_CARE: CareTask[] = [
  { year: 1, when_tr: 'Dikimden sonraki ilk 3 gün', task_tr: `Her gün ağaç başına ${L(WATER_PER_TREE_L.year1)} litre sulama`, source_url: FREMONT_YOUNG_TREE_URL },
  { year: 1, when_tr: 'İlk ay', task_tr: `Haftada bir, ağaç başına ${L(WATER_PER_TREE_L.year1)} litre`, source_url: FREMONT_YOUNG_TREE_URL },
  { year: 1, when_tr: '2.–12. ay', task_tr: `İki haftada bir, ağaç başına ${L(WATER_PER_TREE_L.year1)} litre; yağmurla toprak ıslaksa atlanır`, source_url: FREMONT_YOUNG_TREE_URL },
  { year: 1, when_tr: 'İlk yıl boyunca', task_tr: 'Budama yalnız kuru, hastalıklı veya kırık dallar için; şekil budaması yapılmaz', source_url: ILLINOIS_NEW_TREE_URL },
  { year: 1, when_tr: 'İlkbahar sonu ve sonbahar başı', task_tr: 'Gövdeden birkaç cm uzakta, 8–13 cm kalınlığında malç (yılda iki kez)', source_url: FREMONT_YOUNG_TREE_URL },
  { year: 2, when_tr: 'Dikimden 12–18 ay sonra', task_tr: 'Ağaç kendi ayakta durabiliyorsa herek (destek kazığı) sökülür', source_url: FREMONT_YOUNG_TREE_URL },
  { year: 2, when_tr: '2. yıl', task_tr: 'İlk yapısal (şekil) budama: tek ana gövde korunur, çatallaşan dallar düzeltilir', source_url: FREMONT_YOUNG_TREE_URL },
  { year: 2, when_tr: 'Kök tutana kadar', task_tr: 'Önemli bir yağış yoksa haftada bir sulama', source_url: UMN_WATERING_URL },
  { year: 3, when_tr: 'Sıcak ve kurak aylar', task_tr: `Ayda bir, ağaç başına ${L(WATER_PER_TREE_L.year3)} litre`, source_url: FREMONT_YOUNG_TREE_URL },
  { year: 3, when_tr: '3. yıl', task_tr: 'Yapısal budama gerekiyorsa sürer; ilk yıllarda gübre çok az gerekir, yüksek azotlu gübre verilmez', source_url: CSU_NEW_TREE_URL },
];

export const CARE_CLIMATE_NOTE_TR =
  'Takvim, yazı kurak geçen bir kentin (Fremont, Kaliforniya) belediye rehberinden ve ABD üniversite rehberlerinden alındı. Sulama miktarı toprak, güneş ve rüzgâra göre sahada ayarlanır.';

export const CARE_OWNER_TR =
  'Öneri: ihale veya protokolde ilk 3 yılın bakımının kimde olduğu (belediyenin park ve bahçeler birimi ya da dikimi yapan yüklenici) ve kuruyan fidanın kimin tarafından yenileneceği açıkça yazılmalı.';

// ---------- Quantities and cost ----------

export interface CostLine {
  id: CostItemId;
  label_tr: string;
  /** Plant or detail shown next to the label. */
  detail_tr: string | null;
  quantity: number;
  unit: CostUnit;
  unit_price_try: number | null;
  total_try: number | null;
  basis_tr: string | null;
  source_url: string | null;
  /** True when the price came from the user, not from UNIT_PRICES. */
  user_price: boolean;
  /** True when the price is a general estimate (ESTIMATE_PRICES), filled only on request. */
  estimated: boolean;
  caveat_tr: string | null;
}

export interface CostEstimate {
  lines: CostLine[];
  trees: number;
  /** Sum of the priced lines; null when nothing is priced. */
  priced_total_try: number | null;
  /** True when at least one line of the total is a general estimate. */
  has_estimates: boolean;
  /** Lines that still have no price and for which a general estimate exists. */
  estimable: CostItemId[];
  /** Lines without a price: the total leaves them out. */
  unpriced: CostItemId[];
  year1_water_m3: number | null;
  /** What the quantities follow (the plan on screen). */
  basis_tr: string;
}

function area(s: Scenario | null, id: string): number {
  if (!s?.valid) return 0;
  return s.allocations.filter((a) => a.intervention_id === id).reduce((sum, a) => sum + (a.area_m2 ?? 0), 0);
}

interface Quantities {
  trees: number;
  tree_name: string | null;
  edible_tree: boolean;
  areas: Partial<Record<'planting_area' | 'rain_garden' | 'permeable_paving' | 'urban_agriculture', number>>;
  basis_tr: string;
}

function quantities(analysis: Analysis): Quantities | null {
  const scenario = designScenario(analysis);
  const plantOf = (name: string | null) => analysis.plant_candidates.find((p) => p.name_tr === name) ?? null;
  if (analysis.mode === 'corridor') {
    const plan = streetPlan(analysis);
    if (!plan) return null;
    const withTrees = plan.fill === 'trees' || plan.fill === 'pits_paving';
    const trees = withTrees ? plan.trees_m.length : 0;
    const planted = scenario?.valid ? scenario : null;
    return {
      trees, tree_name: withTrees ? plan.plant_name : null, edible_tree: plantOf(plan.plant_name)?.edible === 'yes',
      areas: planted ? { planting_area: area(planted, 'planting'), rain_garden: area(planted, 'rain_garden'), permeable_paving: area(planted, 'permeable_paving') } : {},
      basis_tr: `Sokak planındaki adetler (${plan.basis})`,
    };
  }
  if (analysis.mode !== 'polygon') return null;
  const landUse = analysis.params.land_use;
  if (landUse === 'trees') {
    const pick = defaultLotTree(analysis);
    if (!pick) return null;
    return { trees: pick.count, tree_name: pick.tree.name_tr, edible_tree: pick.tree.edible === 'yes', areas: {}, basis_tr: 'Alan planındaki ağaç adedi (kare dikim düzeni)' };
  }
  if (!scenario?.valid) return null;
  if (landUse === 'agriculture') {
    return { trees: 0, tree_name: null, edible_tree: false, areas: { urban_agriculture: area(scenario, 'urban_agriculture') }, basis_tr: 'Önerilen seçenekteki tarım alanı' };
  }
  return {
    trees: scenario.allocations.filter((a) => a.intervention_id === 'tree_planting').reduce((n, a) => n + (a.count ?? 0), 0),
    tree_name: null, edible_tree: false,
    areas: { planting_area: area(scenario, 'planting'), rain_garden: area(scenario, 'rain_garden'), permeable_paving: area(scenario, 'permeable_paving') },
    basis_tr: 'Önerilen seçenekteki alanlar',
  };
}

const round0 = (v: number) => Math.round(v);
const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Cost lines for the design on screen. `prices` holds the user's own unit prices (VAT excluded); a user price wins
 * over the reference price, and a null user price means "not entered". Returns null when there is nothing to build.
 */
export function costEstimate(
  analysis: Analysis,
  prices: Partial<Record<CostItemId, number | null>> = {},
  opts: { estimate?: boolean } = {},
): CostEstimate | null {
  const q = quantities(analysis);
  if (!q) return null;
  const year1Water = q.trees > 0 ? round2((q.trees * YEAR1_WATERINGS * WATER_PER_TREE_L.year1) / 1000) : null;
  const rows: { id: CostItemId; quantity: number; unit: CostUnit; detail: string | null }[] = [];
  if (q.trees > 0) {
    rows.push({ id: 'tree_sapling', quantity: q.trees, unit: 'adet', detail: q.tree_name });
    rows.push({ id: 'tree_planting_work', quantity: q.trees, unit: 'adet', detail: null });
  }
  for (const id of ['planting_area', 'rain_garden', 'permeable_paving', 'urban_agriculture'] as const) {
    const v = q.areas[id] ?? 0;
    if (v > 0) rows.push({ id, quantity: round2(v), unit: 'm2', detail: null });
  }
  if (year1Water !== null) rows.push({ id: 'irrigation_water', quantity: year1Water, unit: 'm3', detail: 'en fazla; yağışlı haftalar düşülür' });
  if (rows.length === 0) return null;

  const lines: CostLine[] = rows.map(({ id, quantity, unit, detail }) => {
    const user = prices[id];
    const ref = UNIT_PRICES[id];
    // The reference sapling is an ornamental street tree; a fruit tree is a different product with no sourced price.
    const refUsable = !(id === 'tree_sapling' && q.edible_tree);
    const userPrice = typeof user === 'number' && Number.isFinite(user) && user >= 0;
    const refPrice = refUsable ? ref.price_try : null;
    const est = !userPrice && refPrice === null && opts.estimate ? ESTIMATE_PRICES[id] ?? null : null;
    const price = userPrice ? user : refPrice ?? est?.price_try ?? null;
    return {
      id, label_tr: COST_ITEM_TR[id], detail_tr: detail, quantity, unit,
      unit_price_try: price,
      total_try: price === null ? null : round0(price * quantity),
      basis_tr: userPrice ? 'Kullanıcının girdiği birim fiyat' : refPrice !== null ? ref.basis_tr : est?.basis_tr ?? null,
      source_url: userPrice ? null : refPrice !== null ? ref.source_url : est?.source_url ?? null,
      user_price: userPrice,
      estimated: est !== null,
      caveat_tr: est?.caveat_tr ?? null,
    };
  });
  const priced = lines.filter((l) => l.total_try !== null);
  return {
    lines,
    trees: q.trees,
    priced_total_try: priced.length > 0 ? priced.reduce((s, l) => s + l.total_try!, 0) : null,
    has_estimates: lines.some((l) => l.estimated),
    estimable: lines.filter((l) => l.total_try === null && ESTIMATE_PRICES[l.id] !== undefined).map((l) => l.id),
    unpriced: lines.filter((l) => l.total_try === null).map((l) => l.id),
    year1_water_m3: year1Water,
    basis_tr: q.basis_tr,
  };
}

/** Care tasks for the design: tree care when trees are planted; null for crops or a design without plants. */
export function careSchedule(analysis: Analysis): CareTask[] | null {
  const q = quantities(analysis);
  if (!q) return null;
  const shrubs = (q.areas.planting_area ?? 0) > 0 || (q.areas.rain_garden ?? 0) > 0;
  if (q.trees > 0) return TREE_CARE;
  // Shrubs follow the same early watering rhythm (UMN covers trees and shrubs); tree-only tasks are left out.
  if (shrubs) return TREE_CARE.filter((t) => !/herek|budama|ağaç başına/i.test(t.task_tr)).concat([
    { year: 1, when_tr: 'İlk 2 hafta, sonra 12. haftaya kadar', task_tr: 'Her gün, sonra 2–3 günde bir sulama; her seferde saksı hacminin dörtte biri ile üçte biri kadar su', source_url: UMN_WATERING_URL },
  ]).sort((a, b) => a.year - b.year);
  return null;
}

/** "12.345 ₺" with Turkish thousands separators. */
export function formatTry(v: number): string {
  return `${String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₺`;
}
