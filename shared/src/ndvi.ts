import { z } from 'zod';

/**
 * Measured vegetation (NDVI) from one Sentinel-2 L2A scene, computed by the Microsoft Planetary Computer data API as
 * (B08 − B04) / (B08 + B04) over the drawn area. The server only fetches the statistics; this module classifies them.
 * The value is a measurement from one date, so it changes with season; the date is always shown with it.
 */
export const NDVI_SOURCE_TR = 'Sentinel-2 L2A (Copernicus, ESA) — Microsoft Planetary Computer üzerinden; NDVI = (B08 − B04) / (B08 + B04)';
export const NDVI_SOURCE_URL = 'https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a';
/** Class limits from USGS "Landsat Normalized Difference Vegetation Index" (barren ≤ 0.1, sparse 0.2–0.5, dense ≥ 0.6). */
export const NDVI_CLASS_URL = 'https://www.usgs.gov/landsat-missions/landsat-normalized-difference-vegetation-index';
export const NDVI_BARE_MAX = 0.1;
export const NDVI_SPARSE_MIN = 0.2;
export const NDVI_DENSE_MIN = 0.6;
/** Prototype parameter: scenes with more cloud than this are not used. */
export const NDVI_MAX_CLOUD_PCT = 10;
/** Prototype parameter: how far back a scene is looked for. */
export const NDVI_LOOKBACK_DAYS = 365;

export const NdviClassSchema = z.enum(['water', 'bare', 'very_sparse', 'sparse', 'moderate', 'dense']);
export type NdviClass = z.infer<typeof NdviClassSchema>;
export const NDVI_CLASS_TR: Record<NdviClass, string> = {
  water: 'Su veya gölge', bare: 'Çıplak toprak, kaya veya yapı', very_sparse: 'Çok seyrek bitki örtüsü',
  sparse: 'Seyrek bitki örtüsü (çalı, ot, kuru tarla)', moderate: 'Orta yoğunlukta bitki örtüsü', dense: 'Yoğun bitki örtüsü',
};

export const NdviSummarySchema = z.object({
  status: z.enum(['ok', 'unavailable']),
  scene_id: z.string().nullable(),
  scene_date: z.string().nullable(),
  cloud_pct: z.number().nullable(),
  mean: z.number().nullable(),
  median: z.number().nullable(),
  p2: z.number().nullable(),
  p98: z.number().nullable(),
  valid_pixels: z.number().nullable(),
  class: NdviClassSchema.nullable(),
  class_tr: z.string().nullable(),
  note_tr: z.string(),
  source_tr: z.string(),
  source_url: z.string(),
});
export type NdviSummary = z.infer<typeof NdviSummarySchema>;

export function ndviClass(value: number): NdviClass {
  if (value < 0) return 'water';
  if (value <= NDVI_BARE_MAX) return 'bare';
  if (value < NDVI_SPARSE_MIN) return 'very_sparse';
  if (value < 0.5) return 'sparse';
  if (value < NDVI_DENSE_MIN) return 'moderate';
  return 'dense';
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

export function ndviUnavailable(note_tr = 'Ölçülmüş bitki örtüsü (NDVI) şu an alınamadı; uydu yorumu yalnız görüntüye dayanıyor.'): NdviSummary {
  return { status: 'unavailable', scene_id: null, scene_date: null, cloud_pct: null, mean: null, median: null, p2: null, p98: null,
    valid_pixels: null, class: null, class_tr: null, note_tr, source_tr: NDVI_SOURCE_TR, source_url: NDVI_SOURCE_URL };
}

/** Summary from one statistics answer (titiler format); unavailable when the numbers are missing or out of range. */
export function summarizeNdvi(stats: unknown, scene: { id: string; datetime: string | null; cloud_pct: number | null }): NdviSummary {
  const s = (stats ?? {}) as Record<string, unknown>;
  const mean = num(s.mean), median = num(s.median) ?? mean, valid = num(s.valid_pixels) ?? num(s.count);
  if (mean === null || median === null || mean < -1 || mean > 1 || median < -1 || median > 1 || !valid) return ndviUnavailable();
  const cls = ndviClass(median);
  const date = scene.datetime ? scene.datetime.slice(0, 10) : null;
  return {
    status: 'ok', scene_id: scene.id, scene_date: date, cloud_pct: round2(scene.cloud_pct), mean: round2(mean), median: round2(median),
    p2: round2(num(s.percentile_2)), p98: round2(num(s.percentile_98)), valid_pixels: Math.round(valid), class: cls, class_tr: NDVI_CLASS_TR[cls],
    note_tr: `Tek bir tarihin (${date ?? 'tarih bilinmiyor'}) uydu ölçümü; NDVI mevsime göre değişir. Sınıf sınırları USGS'den alındı.`,
    source_tr: NDVI_SOURCE_TR, source_url: NDVI_SOURCE_URL,
  };
}

/** Plain lines for the model prompt: the measured value is a fact the reading must agree with. */
export function ndviFactLines(ndvi: NdviSummary | null): string[] {
  if (!ndvi || ndvi.status !== 'ok') return ['Ölçülmüş bitki örtüsü (NDVI): yok.'];
  return [`Ölçülmüş bitki örtüsü (NDVI, ${ndvi.scene_date ?? 'tarih bilinmiyor'} tarihli Sentinel-2 sahnesi): alanın çoğu "${ndvi.class_tr}" sınıfında. Bu bir ölçümdür; yeşil örtü yorumun bununla çelişmemeli, çelişiyorsa nedenini (mevsim, sınır, çözünürlük) unknowns_tr içinde açıkla.`];
}

const GREEN = new Set(['grass', 'trees', 'cropland']);
const NON_GREEN = new Set(['bare_soil', 'built', 'paved']);

/**
 * Checks a land-cover reading against the measured NDVI. A reading that sees only green cover on measured bare ground,
 * or only bare/built cover where NDVI is dense, contradicts the measurement. Returns a Turkish reason or null.
 */
export function ndviConflict(kinds: string[], ndvi: NdviSummary | null): string | null {
  if (!ndvi || ndvi.status !== 'ok' || !ndvi.class) return null;
  const seen = kinds.filter((k) => k !== 'unclear' && k !== 'water');
  if (seen.length === 0) return null;
  if (ndvi.class === 'bare' && seen.every((k) => GREEN.has(k))) return 'Yapay zekâ alanı yeşil olarak yorumladı, oysa uydu ölçümüne göre alanda bitki örtüsü yok denecek kadar az.';
  if (ndvi.class === 'dense' && seen.every((k) => NON_GREEN.has(k))) return 'Yapay zekâ alanda bitki görmedi, oysa uydu ölçümüne göre alanda yoğun bitki örtüsü var.';
  return null;
}

/** What the measured class means for the user, in plain Turkish, without numbers. */
export const NDVI_MEANING_TR: Record<NdviClass, string> = {
  water: 'Alan uydudan büyük ölçüde su veya gölge olarak görünüyor.',
  bare: 'Alanda bitki örtüsü yok denecek kadar az; çoğunlukla çıplak toprak, taş veya yapı var.',
  very_sparse: 'Bitki örtüsü çok seyrek; yer yer ot var, toprağın çoğu açıkta.',
  sparse: 'Seyrek bitki örtüsü var; çalı, ot veya kuru tarla ağırlıklı. Dikim için açık yer bulunabilir.',
  moderate: 'Orta yoğunlukta bitki örtüsü var; mevcut yeşili koruyarak tamamlayıcı dikim yapılabilir.',
  dense: 'Yoğun bitki örtüsü var; mevcut ağaç ve bitkileri korumak öncelikli olmalı.',
};
const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** "Nisan 2026" from "2026-04-26"; null when unknown. */
export function monthYearTr(date: string | null): string | null {
  const m = date ? /^(\d{4})-(\d{2})/.exec(date) : null;
  return m ? `${MONTHS_TR[Number(m[2]) - 1]} ${m[1]}` : null;
}
