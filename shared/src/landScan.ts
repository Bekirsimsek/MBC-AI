/**
 * Uygun arazi taraması (land scan): a pure, deterministic first screening of a map region for agriculture or tree
 * planting. The server fetches the inputs (OpenStreetMap features, elevations, climate summary); this module only
 * splits the region into a grid and classifies each cell from those inputs.
 *
 * It is a preliminary screening, never a final finding: there is no soil data. Every threshold below is either taken
 * from a cited source or labelled as a prototype parameter. Unknown values stay null and are said so in plain Turkish.
 */
import { z } from 'zod';
import type { Result } from './result.js';
import type { ClimateSummary, Position } from './schemas.js';

// ---------- Parameters (sourced or labelled as prototype parameters) ----------

export interface ScanParameter { key: string; value: number; unit: string; note_tr: string; url: string | null }

/** Upper slope for tilled agriculture. Land capability class IV starts at "dik eğimli (%12-18)"; I–III are fully tillable. */
export const AGRI_MAX_SLOPE_PCT = 12;
/** Upper slope for tree planting: prototype parameter, boundary of FAO HWSD slope class C8 (> 45 %). */
export const TREE_MAX_SLOPE_PCT = 45;
/** Aridity index (P/PET) at or above which the climate is humid (UNEP-WCMC classes); below it farming needs irrigation. */
export const HUMID_ARIDITY = 0.65;
/** Below this aridity index the climate is arid or hyper-arid (UNEP-WCMC); even trees need regular watering. */
export const ARID_ARIDITY = 0.2;
/** Prototype parameter: an irrigation source closer than this counts as reachable. */
export const WATER_NEAR_M = 500;
/** Prototype parameter: how far beyond the region water features are looked for. */
export const WATER_SEARCH_M = 1500;
/** Prototype parameter: a land cover covering at least this share of a cell decides the cell. */
export const MAJORITY_SHARE = 0.5;
/** Prototype parameter: from this built-up share on, too little open ground is left for a field or a grove. */
export const BUILT_LIMIT_SHARE = 0.3;
/** Prototype parameter: grid cells along the region's longer side (100 cells fit one elevation request). */
export const SCAN_GRID_LONG_SIDE = 10;
export const SCAN_MIN_CELL_M = 50;
/** Prototype limits: one Overpass request must stay small (OSM usage policy). */
export const SCAN_MAX_AREA_KM2 = 4;
export const SCAN_MIN_AREA_KM2 = 0.01;
const SAMPLES_PER_SIDE = 5;

const KTU_URL = 'https://www.ktu.edu.tr/dosyalar/havzaamenajmani_cdd43.pdf';
const HWSD_URL = 'https://www.fao.org/soils-portal/data-hub/soil-maps-and-databases/harmonized-world-soil-database-v12/terrain-data-description/en/';
const ARIDITY_URL = 'https://www.cbd.int/gbo1/chap-01-06.shtml';

export const SCAN_PARAMETERS: ScanParameter[] = [
  { key: 'agri_max_slope', value: AGRI_MAX_SLOPE_PCT, unit: '%', note_tr: 'Tarım için en fazla eğim. Arazi kullanım kabiliyeti IV. sınıf "dik eğimli (%12-18)" ile başlar; I–III. sınıflar işlemeli tarıma uygundur (KTÜ havza amenajmanı ders notu).', url: KTU_URL },
  { key: 'tree_max_slope', value: TREE_MAX_SLOPE_PCT, unit: '%', note_tr: 'Ağaçlandırma için en fazla eğim. Prototip parametresi; sınır FAO HWSD eğim sınıflarından (C8: %45 üstü) alındı.', url: HWSD_URL },
  { key: 'humid_aridity', value: HUMID_ARIDITY, unit: 'P/PET', note_tr: 'Kuraklık indisi 0,65 ve üstü nemli iklimdir; altında tarım sulama ister (UNEP-WCMC sınıfları).', url: ARIDITY_URL },
  { key: 'arid_aridity', value: ARID_ARIDITY, unit: 'P/PET', note_tr: 'Kuraklık indisi 0,20 altı kurak iklimdir; ağaçlar da düzenli sulama ister (UNEP-WCMC sınıfları).', url: ARIDITY_URL },
  { key: 'water_near', value: WATER_NEAR_M, unit: 'm', note_tr: 'Sulama suyuna "yakın" sayılan uzaklık. Prototip parametresi, mevzuat değildir.', url: null },
  { key: 'water_search', value: WATER_SEARCH_M, unit: 'm', note_tr: 'Bölgenin dışında su kaynağı aranan mesafe. Prototip parametresi.', url: null },
  { key: 'built_limit_share', value: BUILT_LIMIT_SHARE, unit: 'pay', note_tr: 'Bir hücrenin bu kadarı yapılaşmışsa tarla veya koru için bütünlüklü açık alan kalmadığı varsayılır. Prototip parametresi.', url: null },
  { key: 'majority_share', value: MAJORITY_SHARE, unit: 'pay', note_tr: 'Bir hücrenin yarısı bina, su veya orman ise hücre ona göre sınıflanır. Prototip parametresi.', url: null },
];

// ---------- Schemas (S1, additive) ----------

export const ScanBBoxSchema = z.object({
  south: z.number().min(-90).max(90),
  west: z.number().min(-180).max(180),
  north: z.number().min(-90).max(90),
  east: z.number().min(-180).max(180),
}).refine((b) => b.north > b.south && b.east > b.west, { message: 'Kuzey güneyden, doğu batıdan büyük olmalı.' });
export type ScanBBox = z.infer<typeof ScanBBoxSchema>;

export const LandScanRequestSchema = z.strictObject({ bbox: ScanBBoxSchema });
export type LandScanRequest = z.infer<typeof LandScanRequestSchema>;

export const ScanClassSchema = z.enum(['agriculture', 'trees', 'unsuitable']);
export type ScanClass = z.infer<typeof ScanClassSchema>;

export const LandScanCellSchema = z.object({
  row: z.number().int().nonnegative(),
  col: z.number().int().nonnegative(),
  bounds: z.object({ south: z.number(), west: z.number(), north: z.number(), east: z.number() }),
  center: z.object({ lat: z.number(), lon: z.number() }),
  class: ScanClassSchema,
  elevation_m: z.number().nullable(),
  slope_pct: z.number().nonnegative().nullable(),
  /** null: no mapped water within the search distance. */
  water_distance_m: z.number().nonnegative().nullable(),
  /** Measured land cover shares from sample points (0–1), not a confidence. */
  built_share: z.number().min(0).max(1),
  water_share: z.number().min(0).max(1),
  forest_share: z.number().min(0).max(1),
  farm_share: z.number().min(0).max(1),
  existing: z.enum(['farmland', 'forest']).nullable(),
  reasons_tr: z.array(z.string()),
});
export type LandScanCell = z.infer<typeof LandScanCellSchema>;

export const LandScanSchema = z.object({
  bbox: z.object({ south: z.number(), west: z.number(), north: z.number(), east: z.number() }),
  area_km2: z.number().positive(),
  cell_size_m: z.number().positive(),
  rows: z.number().int().positive(),
  cols: z.number().int().positive(),
  cells: z.array(LandScanCellSchema),
  counts: z.object({ agriculture: z.number().int(), trees: z.number().int(), unsuitable: z.number().int() }),
  climate_notes_tr: z.array(z.string()),
  notes_tr: z.array(z.string()),
  data_status: z.object({ map: z.boolean(), elevation: z.boolean(), climate: z.boolean() }),
  parameters: z.array(z.object({ key: z.string(), value: z.number(), unit: z.string(), note_tr: z.string(), url: z.string().nullable() })),
});
export type LandScan = z.infer<typeof LandScanSchema>;

// ---------- Map features ----------

export type ScanFeatureKind = 'water_line' | 'water_area' | 'water_point' | 'built' | 'forest' | 'farm';

export interface ScanFeatures {
  water_lines: Position[][];
  water_areas: Position[][];
  water_points: Position[];
  built_areas: Position[][];
  forest_areas: Position[][];
  farm_areas: Position[][];
}

export const emptyScanFeatures = (): ScanFeatures => ({ water_lines: [], water_areas: [], water_points: [], built_areas: [], forest_areas: [], farm_areas: [] });

const WATERWAY_LINES = new Set(['river', 'stream', 'canal', 'ditch', 'drain', 'brook']);
const WATER_AREA_WATERWAY = new Set(['riverbank', 'dock']);
const BUILT_LANDUSE = new Set(['residential', 'commercial', 'industrial', 'retail', 'construction', 'railway', 'military', 'garages', 'cemetery', 'landfill', 'quarry']);
const FOREST_LANDUSE = new Set(['forest']);
const FARM_LANDUSE = new Set(['farmland', 'orchard', 'vineyard', 'greenhouse_horticulture', 'plant_nursery', 'allotments', 'farmyard']);

/** What an OpenStreetMap element means for the scan, from its tags and geometry type; null when irrelevant. */
export function classifyOsmTags(tags: Record<string, string>, geometry: 'point' | 'line' | 'area'): ScanFeatureKind | null {
  if (geometry === 'point') {
    if (tags.man_made === 'water_well' || tags.natural === 'spring') return 'water_point';
    return null;
  }
  if (tags.waterway && WATERWAY_LINES.has(tags.waterway)) return 'water_line';
  if (geometry !== 'area') return null;
  if (tags.natural === 'water' || tags.landuse === 'reservoir' || tags.landuse === 'basin' || (tags.waterway && WATER_AREA_WATERWAY.has(tags.waterway))) return 'water_area';
  if (tags.building) return 'built';
  if (tags.landuse && BUILT_LANDUSE.has(tags.landuse)) return 'built';
  if (tags.natural === 'wood' || (tags.landuse && FOREST_LANDUSE.has(tags.landuse))) return 'forest';
  if (tags.landuse && FARM_LANDUSE.has(tags.landuse)) return 'farm';
  return null;
}

/** Adds one classified element to the feature lists. */
export function addScanFeature(features: ScanFeatures, kind: ScanFeatureKind, coordinates: Position[]): void {
  if (kind === 'water_point') { if (coordinates[0]) features.water_points.push(coordinates[0]); return; }
  if (kind === 'water_line') { if (coordinates.length >= 2) features.water_lines.push(coordinates); return; }
  if (coordinates.length < 4) return;
  const list = { water_area: features.water_areas, built: features.built_areas, forest: features.forest_areas, farm: features.farm_areas }[kind];
  list.push(coordinates);
}

// ---------- Geometry helpers (local equirectangular metres around the region) ----------

const M_PER_DEG = 111_195;
type Frame = { lat0: number; lon0: number; kx: number };
const frameOf = (bbox: ScanBBox): Frame => {
  const lat0 = (bbox.south + bbox.north) / 2;
  return { lat0, lon0: (bbox.west + bbox.east) / 2, kx: M_PER_DEG * Math.cos((lat0 * Math.PI) / 180) };
};
const toXY = (f: Frame, [lon, lat]: Position): [number, number] => [(lon - f.lon0) * f.kx, (lat - f.lat0) * M_PER_DEG];

export function bboxSizeM(bbox: ScanBBox): { width_m: number; height_m: number } {
  const f = frameOf(bbox);
  return { width_m: (bbox.east - bbox.west) * f.kx, height_m: (bbox.north - bbox.south) * M_PER_DEG };
}

function segmentDistance(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Ray casting on lon/lat (fine at cell scale). */
export function pointInRing([x, y]: Position, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type Box = { minX: number; minY: number; maxX: number; maxY: number };
const ringBox = (ring: Position[]): Box => ring.reduce((b, [x, y]) => ({ minX: Math.min(b.minX, x), minY: Math.min(b.minY, y), maxX: Math.max(b.maxX, x), maxY: Math.max(b.maxY, y) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });

/** Shortest distance in metres from a point to the mapped water (0 inside a water area), or null if none was given. */
export function waterDistanceM(point: Position, features: Pick<ScanFeatures, 'water_lines' | 'water_areas' | 'water_points'>, frame: Frame): number | null {
  const p = toXY(frame, point);
  let best = Infinity;
  for (const area of features.water_areas) if (pointInRing(point, area)) return 0;
  for (const line of [...features.water_lines, ...features.water_areas]) {
    for (let i = 1; i < line.length; i++) best = Math.min(best, segmentDistance(p, toXY(frame, line[i - 1]!), toXY(frame, line[i]!)));
  }
  for (const w of features.water_points) { const q = toXY(frame, w); best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1])); }
  return Number.isFinite(best) ? best : null;
}

// ---------- Grid ----------

export interface ScanGridCell { row: number; col: number; bounds: ScanBBox; center: { lat: number; lon: number } }
export interface ScanGrid { rows: number; cols: number; cell_size_m: number; cells: ScanGridCell[] }

/** Square-ish cells, at most SCAN_GRID_LONG_SIDE along the longer side and never smaller than SCAN_MIN_CELL_M. Row 0 is the north edge. */
export function buildScanGrid(bbox: ScanBBox): ScanGrid {
  const { width_m, height_m } = bboxSizeM(bbox);
  const cell = Math.max(SCAN_MIN_CELL_M, Math.max(width_m, height_m) / SCAN_GRID_LONG_SIDE);
  const cols = Math.max(1, Math.min(SCAN_GRID_LONG_SIDE, Math.round(width_m / cell)));
  const rows = Math.max(1, Math.min(SCAN_GRID_LONG_SIDE, Math.round(height_m / cell)));
  const dLon = (bbox.east - bbox.west) / cols, dLat = (bbox.north - bbox.south) / rows;
  const cells: ScanGridCell[] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const north = bbox.north - row * dLat, south = north - dLat, west = bbox.west + col * dLon, east = west + dLon;
    cells.push({ row, col, bounds: { south, west, north, east }, center: { lat: (south + north) / 2, lon: (west + east) / 2 } });
  }
  return { rows, cols, cell_size_m: Math.round(Math.sqrt((width_m / cols) * (height_m / rows))), cells };
}

/** Bounding box grown by a distance in metres, for the water search. */
export function expandBBox(bbox: ScanBBox, metres: number): ScanBBox {
  const f = frameOf(bbox);
  const dLat = metres / M_PER_DEG, dLon = metres / f.kx;
  return { south: bbox.south - dLat, west: bbox.west - dLon, north: bbox.north + dLat, east: bbox.east + dLon };
}

/** Checks the size limits; a Turkish message when the region cannot be scanned. */
export function checkScanArea(bbox: ScanBBox): { ok: true; area_km2: number } | { ok: false; message_tr: string } {
  const { width_m, height_m } = bboxSizeM(bbox);
  const area = (width_m * height_m) / 1e6;
  if (area > SCAN_MAX_AREA_KM2) return { ok: false, message_tr: `Seçilen bölge ${fmt(area)} km². Tarama en fazla ${SCAN_MAX_AREA_KM2} km² (yaklaşık 2 km × 2 km) bölgeyle çalışır; daha küçük bir dikdörtgen çizin.` };
  if (area < SCAN_MIN_AREA_KM2) return { ok: false, message_tr: 'Seçilen bölge çok küçük. En az 100 m × 100 m bir dikdörtgen çizin.' };
  return { ok: true, area_km2: area };
}

// ---------- Slope ----------

/** Slope (%) at each cell from the elevations of neighbouring cell centres (central differences). null where unknown. */
export function cellSlopes(elevations: (number | null)[], rows: number, cols: number, cellWidthM: number, cellHeightM: number): (number | null)[] {
  const at = (r: number, c: number): number | null => (r < 0 || c < 0 || r >= rows || c >= cols ? null : elevations[r * cols + c] ?? null);
  const gradient = (here: number, before: number | null, after: number | null, step: number): number | null => {
    if (before !== null && after !== null) return (after - before) / (2 * step);
    if (after !== null) return (after - here) / step;
    if (before !== null) return (here - before) / step;
    return null;
  };
  const out: (number | null)[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const z = at(r, c);
    if (z === null) { out.push(null); continue; }
    const gx = cols > 1 ? gradient(z, at(r, c - 1), at(r, c + 1), cellWidthM) : 0;
    const gy = rows > 1 ? gradient(z, at(r + 1, c), at(r - 1, c), cellHeightM) : 0;
    if (gx === null || gy === null || (rows === 1 && cols === 1)) { out.push(null); continue; }
    out.push(Math.hypot(gx, gy) * 100);
  }
  return out;
}

// ---------- Classification ----------

const fmt = (v: number, digits = 1): string => String(Math.round(v * 10 ** digits) / 10 ** digits).replace('.', ',');
const share10 = (v: number): string => `yüzde ${Math.max(10, Math.round(v * 10) * 10)}`;
const distanceTr = (m: number): string => (m >= 1000 ? `${fmt(m / 1000)} km` : `${Math.round(m / 10) * 10} m`);

/** Plain Turkish slope name with FAO HWSD slope classes. */
export function slopeClassTr(slope: number): string {
  if (slope < 2) return 'düz';
  if (slope < 5) return 'hafif eğimli';
  if (slope < 10) return 'orta eğimli';
  if (slope < 15) return 'eğimli';
  if (slope < 30) return 'dik';
  if (slope < 45) return 'çok dik';
  return 'sarp';
}

export interface CellInput {
  slope_pct: number | null;
  water_distance_m: number | null;
  built_share: number; water_share: number; forest_share: number; farm_share: number;
  aridity_index: number | null;
  /** true when OpenStreetMap could not be read: land use and water are unknown, not absent. */
  map_missing?: boolean;
}

/** Class and plain Turkish reasons for one cell. Exclusions first, then slope, then water and climate. */
export function classifyCell(c: CellInput): { class: ScanClass; existing: 'farmland' | 'forest' | null; reasons_tr: string[] } {
  if (c.map_missing) return classifyWithoutMap(c);
  const reasons: string[] = [];
  const existing = c.forest_share >= MAJORITY_SHARE ? 'forest' : c.farm_share >= MAJORITY_SHARE ? 'farmland' : null;
  if (c.water_share >= MAJORITY_SHARE) return { class: 'unsuitable', existing, reasons_tr: ['Hücrenin çoğu su yüzeyi (göl, gölet veya dere yatağı).'] };
  if (c.built_share >= MAJORITY_SHARE) return { class: 'unsuitable', existing, reasons_tr: ['Hücrenin çoğu yapılaşmış (bina, yerleşim, sanayi veya benzeri kullanım).'] };
  if (c.built_share >= BUILT_LIMIT_SHARE) return { class: 'unsuitable', existing, reasons_tr: [`Hücrenin ${share10(c.built_share)} kadarı yapılaşmış; tarla veya koru için bütünlüklü açık alan kalmıyor. Aradaki boş parseller için Boş arazi yeşillendirme bölümünü kullanın.`] };
  if (existing === 'forest') return { class: 'unsuitable', existing, reasons_tr: ['Haritada zaten orman veya ağaçlık. Yeni dikim yeri değil; korunmalı.'] };

  const water = c.water_distance_m;
  const waterNear = water !== null && water <= WATER_NEAR_M;
  const waterText = water === null
    ? `Haritada ${distanceTr(WATER_SEARCH_M)} içinde işaretli su kaynağı (dere, kanal, göl, kuyu) yok.`
    : water === 0 ? 'Hücrenin içinde su yüzeyi var.' : `En yakın işaretli su kaynağı yaklaşık ${distanceTr(water)} uzakta.`;

  if (c.slope_pct !== null && c.slope_pct > TREE_MAX_SLOPE_PCT) {
    return { class: 'unsuitable', existing, reasons_tr: [`Arazi ${slopeClassTr(c.slope_pct)} (yaklaşık %${fmt(c.slope_pct, 0)} eğim). Bu eğimde dikim ve bakım zor, erozyon riski yüksek.`] };
  }

  const humid = c.aridity_index !== null && c.aridity_index >= HUMID_ARIDITY;
  const arid = c.aridity_index !== null && c.aridity_index < ARID_ARIDITY;
  const slopeOkForFarm = c.slope_pct === null || c.slope_pct <= AGRI_MAX_SLOPE_PCT;
  let cls: ScanClass;

  if (!slopeOkForFarm) {
    cls = arid && !waterNear ? 'unsuitable' : 'trees';
    reasons.push(`Arazi ${slopeClassTr(c.slope_pct!)} (yaklaşık %${fmt(c.slope_pct!, 0)} eğim); sürülerek yapılan tarım için fazla dik, ağaçlandırma için uygun.`);
  } else if (humid || waterNear) {
    cls = 'agriculture';
    if (c.slope_pct !== null) reasons.push(`Arazi ${slopeClassTr(c.slope_pct)} (yaklaşık %${fmt(c.slope_pct, 0)} eğim); tarıma elverişli.`);
    reasons.push(humid ? 'İklim nemli: yağış, buharlaşmayı karşılıyor; sulamasız tarım mümkün olabilir.' : 'Sulama suyuna yakın.');
  } else {
    cls = arid ? 'unsuitable' : 'trees';
    if (c.slope_pct !== null) reasons.push(`Arazi ${slopeClassTr(c.slope_pct)} (yaklaşık %${fmt(c.slope_pct, 0)} eğim).`);
    reasons.push(arid
      ? 'İklim kurak ve su kaynağı uzak: ağaçlandırma da düzenli sulama ister.'
      : `Yağış tek başına yetmiyor ve sulama suyu ${distanceTr(WATER_NEAR_M)}'den uzak; tarım için kuyu veya sulama hattı gerekir. Kurağa dayanıklı ağaçlandırma daha uygun.`);
  }
  reasons.push(waterText);
  if (c.slope_pct === null) reasons.push('Eğim bilinmiyor (yükseklik verisi alınamadı); sahada kontrol edin.');
  if (c.aridity_index === null) reasons.push('İklim verisi alınamadı; sulama ihtiyacı varsayıldı.');
  if (c.built_share > 0) reasons.push(`Hücrenin ${share10(c.built_share)} kadarı yapılaşmış; uygun bölüm daha küçük.`);
  if (c.forest_share > 0 && c.forest_share < MAJORITY_SHARE) reasons.push(`Hücrenin ${share10(c.forest_share)} kadarı mevcut ağaçlık; orası korunmalı.`);
  if (existing === 'farmland') reasons.push(cls === 'agriculture' ? 'Haritada zaten tarım arazisi olarak işaretli.' : 'Haritada tarım arazisi olarak işaretli; bu tarama tarımı zor buldu, sahada kontrol edin.');
  return { class: cls, existing, reasons_tr: reasons };
}

const MAP_MISSING_TR = 'Harita verisi alınamadı: bina, yol, su ve orman ayrılamadı, su kaynağına uzaklık bilinmiyor.';

/** Without map data only slope and climate are known: no land use exclusions, and water counts as far. */
function classifyWithoutMap(c: CellInput): { class: ScanClass; existing: null; reasons_tr: string[] } {
  const humid = c.aridity_index !== null && c.aridity_index >= HUMID_ARIDITY;
  const arid = c.aridity_index !== null && c.aridity_index < ARID_ARIDITY;
  const slope = c.slope_pct;
  const slopeText = slope === null ? 'Eğim bilinmiyor (yükseklik verisi alınamadı).' : `Arazi ${slopeClassTr(slope)} (yaklaşık %${fmt(slope, 0)} eğim).`;
  let cls: ScanClass;
  let why: string;
  if (slope !== null && slope > TREE_MAX_SLOPE_PCT) { cls = 'unsuitable'; why = 'Bu eğimde dikim ve bakım zor, erozyon riski yüksek.'; }
  else if (arid) { cls = 'unsuitable'; why = 'İklim kurak ve su kaynağı bilinmiyor: ağaçlandırma da düzenli sulama ister.'; }
  else if ((slope === null || slope <= AGRI_MAX_SLOPE_PCT) && humid) { cls = 'agriculture'; why = 'İklim nemli; eğim tarıma elverişli.'; }
  else if (slope === null || slope <= AGRI_MAX_SLOPE_PCT) { cls = 'trees'; why = 'Yağış tek başına yetmiyor ve sulama suyu bilinmiyor; su bulunursa tarım da düşünülebilir.'; }
  else { cls = 'trees'; why = 'Sürülerek yapılan tarım için fazla dik, ağaçlandırma için uygun.'; }
  return { class: cls, existing: null, reasons_tr: [slopeText, why, MAP_MISSING_TR] };
}

/** Share of a cell's sample points inside any of the rings. */
function coverShare(bounds: ScanBBox, rings: { ring: Position[]; box: Box }[]): number {
  const near = rings.filter(({ box }) => box.maxX >= bounds.west && box.minX <= bounds.east && box.maxY >= bounds.south && box.minY <= bounds.north);
  if (near.length === 0) return 0;
  let hits = 0;
  for (let i = 0; i < SAMPLES_PER_SIDE; i++) for (let j = 0; j < SAMPLES_PER_SIDE; j++) {
    const p: Position = [bounds.west + ((i + 0.5) / SAMPLES_PER_SIDE) * (bounds.east - bounds.west), bounds.south + ((j + 0.5) / SAMPLES_PER_SIDE) * (bounds.north - bounds.south)];
    if (near.some(({ ring, box }) => p[0] >= box.minX && p[0] <= box.maxX && p[1] >= box.minY && p[1] <= box.maxY && pointInRing(p, ring))) hits++;
  }
  return hits / (SAMPLES_PER_SIDE * SAMPLES_PER_SIDE);
}

/** Climate facts that apply to the whole region, in plain Turkish. Numbers only from the climate summary. */
export function scanClimateNotes(climate: ClimateSummary | null): string[] {
  if (!climate) return ['İklim verisi alınamadı. Sulama ihtiyacı olduğu varsayıldı; bitki seçimini sahada doğrulayın.'];
  const notes: string[] = [];
  const ai = climate.aridity_index;
  if (ai !== null) {
    const kind = ai < 0.05 ? 'aşırı kurak' : ai < ARID_ARIDITY ? 'kurak' : ai < 0.5 ? 'yarı kurak' : ai < HUMID_ARIDITY ? 'kurak-yarı nemli' : 'nemli';
    notes.push(`İklim ${kind} (kuraklık indisi ${fmt(ai, 2)}). ${ai >= HUMID_ARIDITY ? 'Yağış genelde buharlaşmayı karşılıyor.' : 'Yağış buharlaşmayı karşılamıyor; tarım sulama ister.'}`);
  }
  if (climate.annual_precip_mm !== null) notes.push(`Yıllık yağış yaklaşık ${Math.round(climate.annual_precip_mm)} mm${climate.summer_precip_mm !== null ? `, yazın yalnız ${Math.round(climate.summer_precip_mm)} mm` : ''}.`);
  if (climate.hot_days_over_30_per_year !== null) notes.push(`Yılda ortalama ${Math.round(climate.hot_days_over_30_per_year)} gün 30 °C'yi aşıyor${climate.hot_days_over_30_per_year > 0 ? '; genç fidanlar ilk yıllarda sıcakta sulanmalı.' : '.'}`);
  if (climate.abs_min_c !== null) notes.push(`Son 10 yılın en düşük sıcaklığı ${fmt(climate.abs_min_c)} °C${climate.abs_min_c < 0 ? '; dona dayanıklı tür ve çeşit seçin.' : '; don görülmemiş.'}`);
  notes.push(`İklim verisi Open-Meteo (ERA5), ${climate.grid_note}.`);
  return notes;
}

export interface ScanInput {
  bbox: ScanBBox;
  features: ScanFeatures | null;
  /** Row-major elevations for the grid's cell centres (null entries unknown), or null when elevation failed. */
  elevations: (number | null)[] | null;
  climate: ClimateSummary | null;
}

/** The whole screening. Fails only on an invalid region or without map data (land use cannot be judged then). */
export function scanLand(input: ScanInput): Result<LandScan> {
  const box = ScanBBoxSchema.safeParse(input.bbox);
  if (!box.success) return { ok: false, errors: [{ code: 'INVALID_BBOX', message_tr: 'Seçilen bölge geçersiz.' }] };
  const area = checkScanArea(box.data);
  if (!area.ok) return { ok: false, errors: [{ code: 'SCAN_AREA', message_tr: area.message_tr }] };
  // Without map data the scan still runs on slope and climate, unless elevation is missing too (nothing left to judge).
  if (!input.features && !input.elevations?.some((v) => typeof v === 'number')) return { ok: false, errors: [{ code: 'MAP_DATA_UNAVAILABLE', message_tr: 'Harita ve yükseklik verisi alınamadı; tarama yapılamaz. Biraz sonra tekrar deneyin.' }] };
  const mapMissing = !input.features;
  const features = input.features ?? emptyScanFeatures();

  const bbox = box.data;
  const grid = buildScanGrid(bbox);
  const frame = frameOf(bbox);
  const { width_m, height_m } = bboxSizeM(bbox);
  const elevations = input.elevations && input.elevations.length === grid.cells.length ? input.elevations : null;
  const slopes = elevations ? cellSlopes(elevations, grid.rows, grid.cols, width_m / grid.cols, height_m / grid.rows) : grid.cells.map(() => null);
  const indexed = (rings: Position[][]) => rings.map((ring) => ({ ring, box: ringBox(ring) }));
  const built = indexed(features.built_areas), water = indexed(features.water_areas);
  const forest = indexed(features.forest_areas), farm = indexed(features.farm_areas);
  const aridity = input.climate?.aridity_index ?? null;

  const cells: LandScanCell[] = grid.cells.map((g, i) => {
    const c = {
      slope_pct: slopes[i] === null || slopes[i] === undefined ? null : Math.round(slopes[i]! * 10) / 10,
      water_distance_m: (() => { const d = waterDistanceM([g.center.lon, g.center.lat], features, frame); return d === null || d > WATER_SEARCH_M + Math.max(width_m, height_m) ? null : Math.round(d); })(),
      built_share: coverShare(g.bounds, built), water_share: coverShare(g.bounds, water),
      forest_share: coverShare(g.bounds, forest), farm_share: coverShare(g.bounds, farm),
      aridity_index: aridity, map_missing: mapMissing,
    };
    const decided = classifyCell(c);
    const elevation = elevations?.[i];
    return {
      row: g.row, col: g.col, bounds: g.bounds, center: g.center, class: decided.class,
      elevation_m: typeof elevation === 'number' && Number.isFinite(elevation) ? Math.round(elevation) : null,
      slope_pct: c.slope_pct, water_distance_m: c.water_distance_m,
      built_share: c.built_share, water_share: c.water_share, forest_share: c.forest_share, farm_share: c.farm_share,
      existing: decided.existing, reasons_tr: decided.reasons_tr,
    };
  });

  const counts = { agriculture: 0, trees: 0, unsuitable: 0 };
  for (const cell of cells) counts[cell.class]++;
  const notes = [
    ...(mapMissing ? ['Harita verisi (OpenStreetMap) alınamadı. Sonuç yalnız eğim ve iklime dayanıyor: binalar, yollar, su yüzeyleri ve ormanlar ayrılmadı, su kaynaklarına uzaklık bilinmiyor. Biraz sonra yeniden tarayın.'] : []),
    'Ön tarama, kesin tespit değil. Parçaların sınıfı yalnız eğim, su, iklim ve bugünkü kullanıma göre belirlendi; toprak bilgisi (gösteriliyorsa) bölge geneli için model tahminidir. Toprak derinliği, verimi, tuzluluk, mülkiyet ve imar durumu sahada kontrol edilmeli.',
    "Su kaynakları OpenStreetMap'te işaretli olanlardır; kayıtsız kuyu ve kaynaklar görünmez.",
    elevations
      ? `Eğim, ${grid.cell_size_m} m arayla hücre merkezlerinin yükseklik farkından hesaplandı (Copernicus DEM 90 m, Open-Meteo); hücre içindeki küçük yamaçlar görünmez.`
      : 'Yükseklik verisi alınamadı; eğim hesaba katılmadı.',
  ];
  const warnings = [...(mapMissing ? ['Harita verisi alınamadı; arazi kullanımı ve su kaynakları hesaba katılmadı.'] : []), ...(elevations ? [] : ['Yükseklik verisi alınamadı.']), ...(input.climate ? [] : ['İklim verisi alınamadı.'])];
  return {
    ok: true,
    warnings,
    value: {
      bbox, area_km2: Math.round(area.area_km2 * 100) / 100, cell_size_m: grid.cell_size_m, rows: grid.rows, cols: grid.cols, cells, counts,
      climate_notes_tr: scanClimateNotes(input.climate), notes_tr: notes,
      data_status: { map: !mapMissing, elevation: elevations !== null, climate: input.climate !== null },
      parameters: SCAN_PARAMETERS,
    },
  };
}
