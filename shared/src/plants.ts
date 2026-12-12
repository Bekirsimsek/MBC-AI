/**
 * C7 · Deterministic plant filter (docs/plan.md "Filtre kuralları"). Every rule writes one reasons[] line.
 * Unknown data (null field, no climate, unknown light) never excludes a plant; it makes it at most "conditional".
 * Counts are left null here: they depend on the free stretches of a corridor and are computed by the scenario engine.
 */
import type { ClimateSummary, PlantCandidate, PlantContext, PlantRecord } from './schemas.js';

/** Safety margin on cold hardiness, °C (docs/plan.md). */
export const COLD_MARGIN_C = 2;
/** Below this aridity index (precipitation / ET0) a high-water plant needs irrigation. */
export const DRY_ARIDITY_INDEX = 0.5;

export const SITE_CHECK_REASON = 'Saha kontrolü gerekir: toprak, kök alanı ve yer altı hatları bilinmiyor.';

type Verdict = 'ok' | 'unknown' | 'excluded';

const LIGHT_TR: Record<string, string> = { sun: 'güneş', part: 'yarı gölge', shade: 'gölge' };
const fmt = (v: number): string => String(v).replace('.', ',');

/** Applies every rule to one record and returns its fit with the reasons behind it. */
export function evaluatePlant(record: PlantRecord, climate: ClimateSummary | null, ctx: PlantContext): PlantCandidate {
  const reasons: string[] = [];
  const verdicts: Verdict[] = [];
  const add = (verdict: Verdict, reason: string): void => {
    verdicts.push(verdict);
    reasons.push(reason);
  };

  // Invasive species are never recommended.
  if (record.invasive_risk === 'yes') add('excluded', 'İstilacı tür riski var; önerilmez.');
  else if (record.invasive_risk === 'unknown') add('unknown', 'İstilacılık riski doğrulanmadı.');

  // Cold hardiness against the 10-year absolute minimum.
  if (!climate) add('unknown', 'İklim verisi yok; soğuk ve su uygunluğu doğrulanamadı.');
  if (climate && record.type === 'vegetable') {
    reasons.push('Tek yıllık sebze: kış dayanımı aranmaz; ekim zamanı yerel don tarihine göre seçilir.');
  } else if (climate) {
    if (record.min_temp_c === null) add('unknown', 'Bitkinin soğuğa dayanım sınırı katalogda yok; doğrulanmadı.');
    else if (climate.abs_min_c === null) add('unknown', 'Alanın mutlak minimum sıcaklığı bilinmiyor; soğuk dayanımı doğrulanmadı.');
    else if (record.min_temp_c > climate.abs_min_c + COLD_MARGIN_C)
      add(
        'excluded',
        `Soğuk: bitki en fazla ${fmt(record.min_temp_c)} °C'ye dayanıyor, alanda 10 yılda ${fmt(climate.abs_min_c)} °C görüldü (${COLD_MARGIN_C} °C pay ile uygun değil).`,
      );
    else add('ok', `Soğuk dayanımı uygun (${fmt(record.min_temp_c)} °C, alanın mutlak minimumu ${fmt(climate.abs_min_c)} °C).`);
  }

  // Water need against aridity and irrigation.
  if (record.water_need === null) add('unknown', 'Su ihtiyacı katalogda yok; doğrulanmadı.');
  else if (record.water_need === 'high') {
    if (ctx.irrigation === 'yes') add('ok', 'Su ihtiyacı yüksek; sulama olduğu için uygun.');
    else if (!climate || climate.aridity_index === null) add('unknown', 'Su ihtiyacı yüksek ve kuraklık indeksi bilinmiyor; sulama doğrulanmalı.');
    else if (climate.aridity_index < DRY_ARIDITY_INDEX)
      add('excluded', `Su: ihtiyacı yüksek, kuraklık indeksi ${fmt(climate.aridity_index)} (< ${fmt(DRY_ARIDITY_INDEX)}) ve sulama yok.`);
    else add('ok', `Su ihtiyacı yüksek; kuraklık indeksi ${fmt(climate.aridity_index)} yeterli.`);
  } else add('ok', `Su ihtiyacı ${record.water_need === 'low' ? 'düşük' : 'orta'}.`);

  // Strip width only matters in a corridor; a narrow corridor never forces a tree.
  if (ctx.mode === 'corridor') {
    if (record.min_strip_width_m === null) add('unknown', 'Gereken en az şerit genişliği katalogda yok; doğrulanmadı.');
    else if (ctx.candidate_strip_width_m === null) add('unknown', 'Aday şerit genişliği bilinmiyor; genişlik uygunluğu doğrulanmadı.');
    else if (record.min_strip_width_m > ctx.candidate_strip_width_m)
      add(
        'excluded',
        `Genişlik: en az ${fmt(record.min_strip_width_m)} m şerit gerekiyor, aday şerit ${fmt(ctx.candidate_strip_width_m)} m.`,
      );
    else add('ok', `Genişlik uygun (en az ${fmt(record.min_strip_width_m)} m, aday ${fmt(ctx.candidate_strip_width_m)} m).`);
  }

  // Light: only a known site light can exclude.
  if (ctx.light === 'unknown') add('unknown', 'Alanın ışık durumu bilinmiyor; ışık uygunluğu doğrulanmadı.');
  else if (record.light.length === 0) add('unknown', 'Bitkinin ışık isteği katalogda yok; doğrulanmadı.');
  else if (!record.light.includes(ctx.light)) add('excluded', `Işık: alan ${LIGHT_TR[ctx.light]}, bitki bu koşula uygun değil.`);
  else add('ok', `Işık uygun (${LIGHT_TR[ctx.light]}).`);

  reasons.push(SITE_CHECK_REASON);

  const fit = verdicts.includes('excluded') ? 'excluded' : verdicts.includes('unknown') ? 'conditional' : 'suitable';
  return { ...record, fit, reasons, count: null };
}

/** S2 engine behind filterPlants: every catalog record with its fit and reasons, in catalog order. */
export function filterPlantsImpl(
  catalog: PlantRecord[],
  climate: ClimateSummary | null,
  ctx: PlantContext,
): PlantCandidate[] {
  return (catalog ?? []).map((record) => evaluatePlant(record, climate, ctx));
}
