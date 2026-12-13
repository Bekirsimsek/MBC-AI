import { z } from 'zod';

/**
 * Topsoil (0–30 cm) from ISRIC SoilGrids 2.0: a global 250 m model, not a field sample. The server fetches one point
 * query; this module turns the raw layers into SI values, the USDA texture class and the pH reaction class.
 * Built-up land is masked in SoilGrids, so cities often have no value: then everything stays null.
 */
export const SOIL_SOURCE_TR = 'ISRIC SoilGrids 2.0 (250 m küresel model, CC BY 4.0)';
export const SOIL_SOURCE_URL = 'https://www.isric.org/explore/soilgrids';
export const SOIL_TEXTURE_URL = 'https://www.nrcs.usda.gov/resources/education-and-teaching-materials/soil-texture-calculator';
export const SOIL_PH_URL = 'https://www.nrcs.usda.gov/resources/guides-and-instructions/soil-survey-manual';
export const SOIL_DEPTHS = ['0-5cm', '5-15cm', '15-30cm'] as const;
const DEPTH_WEIGHTS = [5, 10, 15];
export const SOIL_PROPERTIES = ['clay', 'sand', 'silt', 'phh2o', 'soc'] as const;

export const SoilTextureSchema = z.enum(['sand', 'loamy_sand', 'sandy_loam', 'loam', 'silt_loam', 'silt', 'sandy_clay_loam',
  'clay_loam', 'silty_clay_loam', 'sandy_clay', 'silty_clay', 'clay']);
export type SoilTexture = z.infer<typeof SoilTextureSchema>;
export const SOIL_TEXTURE_TR: Record<SoilTexture, string> = {
  sand: 'Kum', loamy_sand: 'Tınlı kum', sandy_loam: 'Kumlu tın', loam: 'Tın', silt_loam: 'Siltli tın', silt: 'Silt',
  sandy_clay_loam: 'Kumlu killi tın', clay_loam: 'Killi tın', silty_clay_loam: 'Siltli killi tın', sandy_clay: 'Kumlu kil',
  silty_clay: 'Siltli kil', clay: 'Kil',
};

export const SoilSummarySchema = z.object({
  status: z.enum(['ok', 'no_data', 'unavailable']),
  clay_pct: z.number().nullable(),
  sand_pct: z.number().nullable(),
  silt_pct: z.number().nullable(),
  ph: z.number().nullable(),
  organic_carbon_g_per_kg: z.number().nullable(),
  texture: SoilTextureSchema.nullable(),
  texture_tr: z.string().nullable(),
  ph_class_tr: z.string().nullable(),
  depth_label: z.string(),
  note_tr: z.string(),
  source_tr: z.string(),
  source_url: z.string(),
});
export type SoilSummary = z.infer<typeof SoilSummarySchema>;

/** USDA soil texture triangle (NRCS); percentages of the fine earth, summing to 100. */
export function usdaTexture(sand: number, silt: number, clay: number): SoilTexture {
  if (silt + 1.5 * clay < 15) return 'sand';
  if (silt + 2 * clay < 30) return 'loamy_sand';
  if ((clay >= 7 && clay < 20 && sand > 52) || (clay < 7 && silt < 50)) return 'sandy_loam';
  if (clay >= 7 && clay < 27 && silt >= 28 && silt < 50 && sand <= 52) return 'loam';
  if (silt >= 80 && clay < 12) return 'silt';
  if ((silt >= 50 && clay >= 12 && clay < 27) || (silt >= 50 && silt < 80 && clay < 12)) return 'silt_loam';
  if (clay >= 20 && clay < 35 && silt < 28 && sand > 45) return 'sandy_clay_loam';
  if (clay >= 27 && clay < 40 && sand > 20 && sand <= 45) return 'clay_loam';
  if (clay >= 27 && clay < 40 && sand <= 20) return 'silty_clay_loam';
  if (clay >= 35 && sand > 45) return 'sandy_clay';
  if (clay >= 40 && silt >= 40) return 'silty_clay';
  if (clay >= 40) return 'clay';
  // Remaining corner cases of the triangle border (e.g. clay 20–27 with sand ≤ 45 and silt < 28).
  return clay >= 27 ? 'clay_loam' : 'sandy_clay_loam';
}

/** Soil reaction classes of the USDA Soil Survey Manual. */
export function phClassTr(ph: number): string {
  if (ph < 4.5) return 'Aşırı asidik';
  if (ph < 5.1) return 'Çok kuvvetli asidik';
  if (ph < 5.6) return 'Kuvvetli asidik';
  if (ph < 6.1) return 'Orta asidik';
  if (ph < 6.6) return 'Hafif asidik';
  if (ph < 7.4) return 'Nötr';
  if (ph < 7.9) return 'Hafif bazik (alkali)';
  if (ph < 8.5) return 'Orta bazik (alkali)';
  if (ph < 9.1) return 'Kuvvetli bazik (alkali)';
  return 'Çok kuvvetli bazik (alkali)';
}

const base = (status: SoilSummary['status'], note_tr: string): SoilSummary => ({
  status, clay_pct: null, sand_pct: null, silt_pct: null, ph: null, organic_carbon_g_per_kg: null, texture: null, texture_tr: null,
  ph_class_tr: null, depth_label: '0–30 cm', note_tr, source_tr: SOIL_SOURCE_TR, source_url: SOIL_SOURCE_URL,
});
export function soilUnavailable(): SoilSummary {
  return base('unavailable', 'Toprak verisi (SoilGrids) şu an alınamadı; toprak sahada incelenmeli.');
}

type Layer = { name?: unknown; unit_measure?: { d_factor?: unknown }; depths?: { label?: unknown; values?: { mean?: unknown } }[] };
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Depth-weighted 0–30 cm mean of one layer in target units; null when any depth is missing. */
function layerMean(layers: Layer[], name: string): number | null {
  const layer = layers.find((l) => l?.name === name);
  const factor = typeof layer?.unit_measure?.d_factor === 'number' && layer.unit_measure.d_factor > 0 ? layer.unit_measure.d_factor : null;
  if (!layer || !factor || !Array.isArray(layer.depths)) return null;
  let sum = 0;
  for (const [i, label] of SOIL_DEPTHS.entries()) {
    const v = layer.depths.find((d) => d?.label === label)?.values?.mean;
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    sum += (v / factor) * DEPTH_WEIGHTS[i]!;
  }
  return sum / DEPTH_WEIGHTS.reduce((a, b) => a + b, 0);
}

/** Summary from a SoilGrids `properties/query` answer. */
export function summarizeSoil(data: unknown): SoilSummary {
  const layers = (data as { properties?: { layers?: unknown } })?.properties?.layers;
  if (!Array.isArray(layers)) return soilUnavailable();
  const clay = layerMean(layers, 'clay'), sand = layerMean(layers, 'sand'), silt = layerMean(layers, 'silt');
  const ph = layerMean(layers, 'phh2o'), soc = layerMean(layers, 'soc');
  const total = clay !== null && sand !== null && silt !== null ? clay + sand + silt : null;
  if (total === null || total <= 0) {
    return base('no_data', 'Bu nokta için SoilGrids değeri yok (yapılaşmış alanlar, su ve kayalık yerler modelde maskelenir). Toprak sahada incelenmeli.');
  }
  const [c, s, si] = [clay!, sand!, silt!].map((v) => (v / total) * 100) as [number, number, number];
  const texture = usdaTexture(s, si, c);
  const validPh = ph !== null && ph > 0 && ph < 14 ? round1(ph) : null;
  return {
    status: 'ok', clay_pct: round1(c), sand_pct: round1(s), silt_pct: round1(si), ph: validPh,
    organic_carbon_g_per_kg: soc !== null && soc >= 0 ? round1(soc) : null, texture, texture_tr: SOIL_TEXTURE_TR[texture],
    ph_class_tr: validPh === null ? null : phClassTr(validPh), depth_label: '0–30 cm',
    note_tr: '250 m çözünürlüklü küresel modelden tahmin; parsel ölçeğinde farklı olabilir. Dikim veya tarım kararından önce toprak analizi yaptırın.',
    source_tr: SOIL_SOURCE_TR, source_url: SOIL_SOURCE_URL,
  };
}

export function soilFactLines(soil: SoilSummary | null): string[] {
  if (!soil || soil.status !== 'ok') return ['Toprak verisi: yok.'];
  return [`Model toprak verisi (SoilGrids, 250 m, 0–30 cm): doku sınıfı "${soil.texture_tr}"${soil.ph_class_tr ? `, tepkime "${soil.ph_class_tr}"` : ''}. Bu bir modeldir, saha ölçümü değildir.`];
}

/** What the texture means for planting, in plain Turkish, from the general behaviour of the USDA texture groups. */
export function soilMeaningTr(soil: SoilSummary): string | null {
  if (soil.status !== 'ok' || !soil.texture) return null;
  const t = soil.texture;
  const base = t === 'sand' || t === 'loamy_sand' ? 'Kumlu, suyu hızlı geçiren bir toprak; sık sulama ister, kuraklığa dayanıklı türler daha uygun.'
    : t === 'sandy_clay' || t === 'silty_clay' || t === 'clay' ? 'Ağır killi bir toprak; suyu yavaş süzer, dikimde drenaj ve kök havalanması önemli.'
    : t === 'sandy_clay_loam' || t === 'clay_loam' || t === 'silty_clay_loam' ? 'Killi tınlı, suyu iyi tutan bir toprak; çoğu bitki için uygun, fazla sulamada su birikebilir.'
    : 'Dengeli, işlenmesi kolay bir toprak; çoğu bitki için uygun.';
  const ph = soil.ph === null ? '' : soil.ph >= 7.9 ? ' Toprak kireçli (bazik); kireci seven ya da tolere eden türler seçilmeli.'
    : soil.ph < 5.6 ? ' Toprak asidik; asidik toprağı seven türler seçilmeli.' : '';
  return base + ph;
}
