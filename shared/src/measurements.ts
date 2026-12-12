/**
 * C2 · Measurement merging and the computeMeasurements engine behind the S2 signature in index.ts.
 * Priority: field > map > photo_calibrated > ai_observation. When a lower-priority source differs from the chosen value
 * by more than 15 %, its method is listed in conflict_with. Values are never averaged.
 */
import {
  candidateAreaPolygon,
  corridorCandidate,
  effectiveLength,
  lineLengthM,
  mergeIntervals,
  validatePolygon,
} from './geometry.js';
import { SIDEWALK_DERIVED_SOURCE, SIDEWALK_TAG_SOURCE } from './roadWidth.js';
import type { Result } from './result.js';
import type {
  DesignParams,
  ErrorDetail,
  FieldMeasurement,
  GeometryMode,
  MeasureMethod,
  Measurement,
  MeasurementKey,
  SiteGeometry,
} from './schemas.js';

/** Highest priority first. */
export const METHOD_PRIORITY: readonly MeasureMethod[] = ['field', 'map', 'photo_calibrated', 'ai_observation'];

/**
 * Prototype parameter (not regulation): a field AREA more than this factor away from the drawn area is rejected as a
 * likely input error. Widths are exempt, because a drawn cross-section of a sidewalk is far less precise than a tape.
 */
export const GROSS_MISMATCH_RATIO = 2;

/** Prototype plausibility thresholds for warnings only (never block): sidewalk width and pilot corridor length. */
export const PLAUSIBLE_SIDEWALK_MAX_M = 20;
export const PILOT_CORRIDOR_MAX_M = 2000;

/** Relative difference above which two sources are reported as conflicting (docs/plan.md). */
export const CONFLICT_THRESHOLD = 0.15;

export const MEASUREMENT_UNITS: Record<MeasurementKey, 'm' | 'm2'> = {
  site_area: 'm2',
  protected_area: 'm2',
  candidate_area: 'm2',
  corridor_length: 'm',
  effective_length: 'm',
  sidewalk_width_min: 'm',
  sidewalk_width_max: 'm',
  candidate_strip_width: 'm',
  road_width: 'm',
};

/** Turkish labels for user-facing text (keys and methods are code identifiers, never shown raw). */
export const MEASUREMENT_LABEL_TR: Record<MeasurementKey, string> = {
  site_area: 'Saha alanı',
  protected_area: 'Korunan alan',
  candidate_area: 'Aday alan',
  corridor_length: 'Koridor uzunluğu',
  effective_length: 'Etkin uzunluk',
  sidewalk_width_min: 'En dar kaldırım genişliği',
  sidewalk_width_max: 'En geniş kaldırım genişliği',
  candidate_strip_width: 'Aday şerit genişliği',
  road_width: 'Yol genişliği (binadan binaya)',
};

export const METHOD_LABEL_TR: Record<MeasureMethod, string> = {
  field: 'saha ölçüsü',
  map: 'harita çizimi',
  photo_calibrated: 'kalibre fotoğraf',
  ai_observation: 'AI gözlemi',
};

/** One-line Turkish description of a measurement conflict, e.g. for warnings and scenario conditions. */
export function conflictTextTr(m: Measurement): string {
  return `${MEASUREMENT_LABEL_TR[m.key]}: ${METHOD_LABEL_TR[m.method]} ile ${m.conflict_with.map((x) => METHOD_LABEL_TR[x]).join(', ')} %15'ten fazla farklı`;
}

const POLYGON_KEYS: readonly MeasurementKey[] = ['site_area', 'protected_area', 'candidate_area'];
const CORRIDOR_KEYS: readonly MeasurementKey[] = [
  'corridor_length',
  'effective_length',
  'sidewalk_width_min',
  'sidewalk_width_max',
  'candidate_strip_width',
  'candidate_area',
  'road_width',
];

const MAP_SOURCE = 'Harita çizimi (Turf.js, WGS84)';
const MAP_UNCERTAINTY = 'çizim hassasiyetine bağlı';
export const ESTIMATE_SOURCE = 'Haritadan tahmin edildi: OpenStreetMap bina izleri arası (binadan binaya)';
export const PHOTO_SOURCE = 'Fotoğraftan yapay zekâ tahmini';
const PHOTO_UNCERTAINTY = 'tek fotoğraftan kaba tahmin, düşük güven';
const ESTIMATE_UNCERTAINTY = 'bina önünde bahçe veya avlu varsa gerçek yol daha dardır';
const FIELD_SOURCE = 'Saha ölçümü (kullanıcı girişi)';

/** One value for a measurement key from one source. */
export interface MeasurementCandidate {
  method: MeasureMethod;
  value: number | null;
  source: string;
  uncertainty: string | null;
}

const rank = (method: MeasureMethod): number => METHOD_PRIORITY.indexOf(method);

/** True when `other` differs from `chosen` by more than 15 % of the chosen value. */
export function isConflict(chosen: number, other: number): boolean {
  if (chosen === 0) return other !== 0;
  return Math.abs(other - chosen) / Math.abs(chosen) > CONFLICT_THRESHOLD;
}

/**
 * Picks the highest-priority known value and lists every lower-priority source that disagrees by more than 15 %.
 * Unknown (null) candidates never win and never conflict. Returns null when there is no candidate at all.
 */
export function resolveMeasurement(key: MeasurementKey, candidates: readonly MeasurementCandidate[]): Measurement | null {
  if (candidates.length === 0) return null;
  const ordered = [...candidates].sort((a, b) => rank(a.method) - rank(b.method));
  const chosen = ordered.find((c) => c.value !== null) ?? ordered[0]!;
  const conflicts: MeasureMethod[] = [];
  if (chosen.value !== null) {
    for (const c of ordered) {
      if (c === chosen || c.value === null || c.method === chosen.method) continue;
      if (isConflict(chosen.value, c.value) && !conflicts.includes(c.method)) conflicts.push(c.method);
    }
  }
  return {
    key,
    value: chosen.value,
    unit: MEASUREMENT_UNITS[key],
    method: chosen.method,
    source: chosen.source,
    uncertainty: chosen.uncertainty,
    conflict_with: conflicts,
  };
}

/** Rounds to centimetres / cm²-level precision so tiny floating point noise never reaches the UI. */
export function roundMeasure(value: number | null): number | null {
  return value === null ? null : Math.round(value * 100) / 100;
}

/** The weaker (lower-priority) of two methods: a derived value is only as reliable as its weakest input. */
function weakest(...methods: MeasureMethod[]): MeasureMethod {
  return methods.reduce((a, b) => (rank(a) >= rank(b) ? a : b));
}

const fmt = (value: number): string => String(roundMeasure(value)).replace('.', ',');

function fieldCandidates(field: FieldMeasurement[], key: MeasurementKey): MeasurementCandidate[] {
  return field
    .filter((f) => f.key === key)
    .map((f) => ({ method: 'field' as const, value: f.value, source: f.note ? `${FIELD_SOURCE}: ${f.note}` : FIELD_SOURCE, uncertainty: null }));
}

function checkField(field: FieldMeasurement[], mode: GeometryMode): { errors: ErrorDetail[]; warnings: string[] } {
  const errors: ErrorDetail[] = [];
  const warnings: string[] = [];
  const allowed = mode === 'polygon' ? POLYGON_KEYS : CORRIDOR_KEYS;
  for (const f of field) {
    if (!(typeof f.value === 'number' && Number.isFinite(f.value) && f.value > 0)) {
      errors.push({ code: 'FIELD_VALUE_INVALID', message_tr: `Saha ölçüsü "${MEASUREMENT_LABEL_TR[f.key]}" sıfırdan büyük bir sayı olmalı.` });
    } else if (MEASUREMENT_UNITS[f.key] !== f.unit) {
      errors.push({
        code: 'FIELD_UNIT_MISMATCH',
        message_tr: `Saha ölçüsü "${MEASUREMENT_LABEL_TR[f.key]}" için birim ${MEASUREMENT_UNITS[f.key]} olmalı (girilen: ${f.unit}).`,
      });
    } else if (!allowed.includes(f.key)) {
      warnings.push(`Saha ölçüsü "${MEASUREMENT_LABEL_TR[f.key]}" bu modda kullanılmıyor ve yok sayıldı.`);
    }
  }
  return { errors, warnings };
}

function pushResolved(out: Measurement[], key: MeasurementKey, candidates: MeasurementCandidate[]): Measurement | null {
  const m = resolveMeasurement(key, candidates);
  if (!m) return null;
  const rounded = { ...m, value: roundMeasure(m.value) };
  out.push(rounded);
  return rounded;
}

function polygonMeasurements(geometry: SiteGeometry, field: FieldMeasurement[]): Result<{ measurements: Measurement[] }> {
  if (geometry.site.type !== 'Polygon') {
    return {
      ok: false,
      errors: [{ code: 'GEOMETRY_MODE_MISMATCH', message_tr: 'Boş arazi modunda saha bir çokgen olarak çizilmeli.' }],
    };
  }
  const site = validatePolygon(geometry.site, 'Saha çokgeni');
  if (!site.ok) return site;
  const candidate = candidateAreaPolygon(geometry.site, geometry.protected);
  if (!candidate.ok) return candidate;

  // A field area more than 2× off the drawn area is almost certainly a typo or the wrong site; refuse it instead of
  // letting it drive the scenarios. Smaller differences follow the normal priority rule (field wins, conflict shown).
  const mapArea: Partial<Record<MeasurementKey, number>> = {
    site_area: candidate.value.site_area_m2,
    protected_area: candidate.value.protected_area_m2,
    candidate_area: candidate.value.site_area_m2 - candidate.value.protected_area_m2,
  };
  const gross = field.filter((f) => {
    const drawn = mapArea[f.key];
    return drawn !== undefined && drawn > 0 && (f.value / drawn > GROSS_MISMATCH_RATIO || drawn / f.value > GROSS_MISMATCH_RATIO);
  });
  if (gross.length > 0) {
    return {
      ok: false,
      errors: gross.map((f) => ({
        code: 'FIELD_GROSS_MISMATCH',
        message_tr: `Saha ölçüsü "${MEASUREMENT_LABEL_TR[f.key]}" (${fmt(f.value)} m²) çizilen değerin (${fmt(mapArea[f.key]!)} m²) ${GROSS_MISMATCH_RATIO} katından fazla farklı; giriş hatası veya yanlış alan olabilir. Ölçüyü veya çizimi düzeltin.`,
      })),
    };
  }

  const out: Measurement[] = [];
  const mapCandidate = (value: number, source = MAP_SOURCE): MeasurementCandidate => ({
    method: 'map',
    value,
    source,
    uncertainty: MAP_UNCERTAINTY,
  });
  const siteArea = pushResolved(out, 'site_area', [mapCandidate(candidate.value.site_area_m2), ...fieldCandidates(field, 'site_area')]);
  const protectedArea = pushResolved(out, 'protected_area', [
    mapCandidate(candidate.value.protected_area_m2, `${MAP_SOURCE}; çakışmalar bir kez sayıldı, sahaya kırpıldı`),
    ...fieldCandidates(field, 'protected_area'),
  ]);

  // Derived candidate area follows the winning site and protected values, so a field site area is respected.
  const derivedMethod = weakest(siteArea!.method, protectedArea!.method);
  const derived = Math.max(0, (siteArea!.value ?? 0) - (protectedArea!.value ?? 0));
  pushResolved(out, 'candidate_area', [
    {
      method: derivedMethod,
      value: derived,
      source: 'Saha alanı − korunan alan',
      uncertainty: derivedMethod === 'map' ? MAP_UNCERTAINTY : null,
    },
    ...fieldCandidates(field, 'candidate_area'),
  ]);
  return { ok: true, value: { measurements: out }, warnings: candidate.warnings };
}

function corridorMeasurements(
  geometry: SiteGeometry,
  params: DesignParams,
  field: FieldMeasurement[],
): Result<{ measurements: Measurement[] }> {
  if (geometry.site.type !== 'LineString') {
    return {
      ok: false,
      errors: [{ code: 'GEOMETRY_MODE_MISMATCH', message_tr: 'Sokak/cadde modunda saha bir merkez çizgisi olarak çizilmeli.' }],
    };
  }
  const lengthM = lineLengthM(geometry.site);
  if (!(lengthM > 0)) {
    return {
      ok: false,
      errors: [{ code: 'LINE_TOO_SHORT', message_tr: 'Merkez çizgisinin uzunluğu sıfır. En az iki farklı nokta işaretleyin.' }],
    };
  }

  const warnings: string[] = [];
  const out: Measurement[] = [];

  const length = pushResolved(out, 'corridor_length', [
    { method: 'map', value: lengthM, source: MAP_SOURCE, uncertainty: MAP_UNCERTAINTY },
    ...fieldCandidates(field, 'corridor_length'),
  ])!;
  const lengthValue = length.value ?? lengthM;

  if (geometry.excluded_intervals.some((i) => i.end_m > lengthValue)) {
    warnings.push('Bazı engel aralıkları çizginin sonunu aşıyor; çizgi uzunluğuna kırpıldı.');
  }
  const merged = mergeIntervals(geometry.excluded_intervals);
  const effective = pushResolved(out, 'effective_length', [
    {
      method: length.method,
      value: effectiveLength(lengthValue, merged),
      source: merged.length === 0 ? 'Merkez çizgisi, engel aralığı yok' : `Merkez çizgisi − birleştirilmiş ${merged.length} engel aralığı`,
      uncertainty: length.uncertainty,
    },
    ...fieldCandidates(field, 'effective_length'),
  ])!;

  // Sidewalk width: map sections and field values are separate candidates for min and max.
  const sectionWidths = geometry.sections.map(lineLengthM).filter((w) => w > 0);
  if (sectionWidths.length < geometry.sections.length) warnings.push('Uzunluğu sıfır olan enkesit çizgileri yok sayıldı.');
  const widthCandidates = (key: 'sidewalk_width_min' | 'sidewalk_width_max'): MeasurementCandidate[] => {
    const list = fieldCandidates(field, key);
    if (sectionWidths.length > 0) {
      const value = key === 'sidewalk_width_min' ? Math.min(...sectionWidths) : Math.max(...sectionWidths);
      list.push({ method: 'map', value, source: `${MAP_SOURCE}, ${sectionWidths.length} enkesit`, uncertainty: MAP_UNCERTAINTY });
    } else if (geometry.map_sidewalk) {
      const derived = geometry.map_sidewalk.from === 'derived';
      list.push({ method: 'map', value: geometry.map_sidewalk.width_m, source: derived ? SIDEWALK_DERIVED_SOURCE : SIDEWALK_TAG_SOURCE,
        uncertainty: derived ? 'iki yandaki kaldırım eşit varsayıldı; bina önünde bahçe varsa gerçek kaldırım daha dardır' : 'gönüllülerin girdiği harita verisi' });
    }
    if (geometry.photo_widths?.sidewalk_m) {
      list.push({ method: 'ai_observation', value: geometry.photo_widths.sidewalk_m, source: PHOTO_SOURCE, uncertainty: PHOTO_UNCERTAINTY });
    }
    if (list.length === 0) list.push({ method: 'map', value: null, source: 'Kaldırım genişliği ölçülmedi', uncertainty: null });
    return list;
  };
  const widthMin = pushResolved(out, 'sidewalk_width_min', widthCandidates('sidewalk_width_min'))!;
  const widthMax = pushResolved(out, 'sidewalk_width_max', widthCandidates('sidewalk_width_max'))!;
  if (widthMax.value !== null && widthMax.value > PLAUSIBLE_SIDEWALK_MAX_M) {
    warnings.push(
      `Kaldırım genişliği ${fmt(widthMax.value)} m görünüyor; enkesit çizgisinin yalnız kaldırımı, ona dik olarak kapsadığını kontrol edin (${PLAUSIBLE_SIDEWALK_MAX_M} m üstü olağandışı kabul edildi, prototip eşiği).`,
    );
  }
  if (lengthValue > PILOT_CORRIDOR_MAX_M) {
    warnings.push(`Koridor ${fmt(lengthValue)} m uzunluğunda; pilot ölçeğinin (${PILOT_CORRIDOR_MAX_M} m) üstünde. Tek bir kesit tüm koridoru temsil etmeyebilir.`);
  }
  if (sectionWidths.length === 1 && fieldCandidates(field, 'sidewalk_width_min').length === 0) {
    warnings.push('Kaldırım genişliği tek noktada ölçüldü; değişken genişlik için en az 2 enkesit önerilir.');
  }

  let strip: Measurement;
  if (widthMin.value === null) {
    warnings.push('Kaldırım genişliği bilinmiyor; aday şerit ve aday alan hesaplanamadı. Enkesit çizin veya saha ölçüsü girin.');
    strip = pushResolved(out, 'candidate_strip_width', [
      { method: 'map', value: null, source: 'Kaldırım genişliği ölçülmedi', uncertainty: null },
      ...fieldCandidates(field, 'candidate_strip_width'),
    ])!;
  } else {
    const maxW = widthMax.value ?? widthMin.value;
    const cc = corridorCandidate(widthMin.value, maxW, params);
    strip = pushResolved(out, 'candidate_strip_width', [
      {
        method: widthMin.method,
        value: cc.width_m,
        source: `${fmt(widthMin.value)} m (en dar) − ${fmt(params.pedestrian_clear_m)} m (yaya) − ${fmt(params.buffer_m)} m (tampon), prototip parametresi`,
        uncertainty: `Üst sınır (en geniş ölçüyle): ${fmt(cc.upper_width_m)} m; senaryoda kullanılmaz`,
      },
      ...fieldCandidates(field, 'candidate_strip_width'),
    ])!;
  }

  if (strip.value === 0) {
    warnings.push('Bu kesitte yaya geçişini ve tamponu koruyarak bitkilendirme alanı yok.');
  }

  const areaCandidates = fieldCandidates(field, 'candidate_area');
  if (strip.value !== null && effective.value !== null) {
    areaCandidates.push({
      method: weakest(effective.method, strip.method),
      value: effective.value * strip.value,
      source: `${fmt(effective.value)} m (etkin uzunluk) × ${fmt(strip.value)} m (aday şerit)`,
      uncertainty: strip.uncertainty,
    });
  } else {
    areaCandidates.push({ method: 'map', value: null, source: 'Aday şerit genişliği bilinmiyor', uncertainty: null });
  }
  pushResolved(out, 'candidate_area', areaCandidates);

  // Road width (building line to building line): only reported when drawn or measured, so older analyses are unchanged.
  const roadWidths = (geometry.road_sections ?? []).map(lineLengthM).filter((w) => w > 0);
  const roadCandidates = fieldCandidates(field, 'road_width');
  if (roadWidths.length > 0) {
    roadCandidates.push({ method: 'map', value: Math.min(...roadWidths), source: `${MAP_SOURCE}, ${roadWidths.length} yol enkesiti (en dar)`, uncertainty: MAP_UNCERTAINTY });
  } else if (geometry.estimated_road_section && lineLengthM(geometry.estimated_road_section) > 0) {
    roadCandidates.push({ method: 'map', value: lineLengthM(geometry.estimated_road_section), source: ESTIMATE_SOURCE, uncertainty: ESTIMATE_UNCERTAINTY });
  }
  if (geometry.photo_widths?.road_m) {
    roadCandidates.push({ method: 'ai_observation', value: geometry.photo_widths.road_m, source: PHOTO_SOURCE, uncertainty: PHOTO_UNCERTAINTY });
  }
  if (roadCandidates.length > 0) pushResolved(out, 'road_width', roadCandidates);

  return { ok: true, value: { measurements: out }, warnings };
}

/**
 * Engine for the S2 computeMeasurements signature. Polygon mode: site, protected and candidate area.
 * Corridor mode: length, effective length, sidewalk width range, candidate strip width and area.
 */
export function computeMeasurementsImpl(
  geometry: SiteGeometry,
  mode: GeometryMode,
  params: DesignParams,
  field: FieldMeasurement[],
): Result<{ measurements: Measurement[] }> {
  if (!geometry || !geometry.site) {
    return { ok: false, errors: [{ code: 'GEOMETRY_MISSING', message_tr: 'Önce haritada sahayı çizin.' }] };
  }
  const fieldCheck = checkField(field ?? [], mode);
  if (fieldCheck.errors.length > 0) return { ok: false, errors: fieldCheck.errors };
  const usable = (field ?? []).filter((f) => (mode === 'polygon' ? POLYGON_KEYS : CORRIDOR_KEYS).includes(f.key));

  let result: Result<{ measurements: Measurement[] }>;
  try {
    result = mode === 'polygon' ? polygonMeasurements(geometry, usable) : corridorMeasurements(geometry, params, usable);
  } catch {
    // Turf can throw on pathological input that slipped past validation; report it instead of crashing the server.
    return {
      ok: false,
      errors: [{ code: 'GEOMETRY_INVALID', message_tr: 'Çizim hesaplanamadı. Şekli silip yeniden çizin.' }],
    };
  }
  if (!result.ok) return result;
  const conflicts = result.value.measurements.filter((m) => m.conflict_with.length > 0);
  const conflictWarnings = conflicts.map(
    (m) => `${conflictTextTr(m)}; öncelik kuralına göre ${METHOD_LABEL_TR[m.method]} kullanıldı, ortalama alınmadı. Ölçüyü veya çizimi kontrol edin.`,
  );
  return { ok: true, value: result.value, warnings: [...fieldCheck.warnings, ...result.warnings, ...conflictWarnings] };
}
