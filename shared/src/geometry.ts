/**
 * C2 · Geometry engine (Turf.js, WGS84 GeoJSON [lon, lat]).
 * Pure and deterministic: no network, files, time or randomness. User errors never throw; they come back as Result.
 * Algorithms follow docs/plan.md "Geometri algoritmaları". Widths are prototype parameters, not regulation.
 */
import {
  area as turfArea,
  difference as turfDifference,
  featureCollection,
  intersect as turfIntersect,
  kinks as turfKinks,
  length as turfLength,
  lineString as turfLineString,
  polygon as turfPolygon,
  union as turfUnion,
} from '@turf/turf';
import type { Feature, MultiPolygon as GeoMultiPolygon, Polygon as GeoPolygon } from 'geojson';
import type { Result } from './result.js';
import type { DesignParams, ErrorDetail, LineString, Polygon } from './schemas.js';

/** Pilot limits from docs/plan.md (prototype parameters). */
export const MIN_POLYGON_AREA_M2 = 1;
export const MAX_POLYGON_AREA_M2 = 50_000;

/** Below this many m² a protected-area overflow is treated as drawing noise, not reported. */
const OVERFLOW_TOLERANCE_M2 = 0.01;

/** Area or merged-area geometry that may be split into several parts after clipping. */
export type AreaGeometry = GeoPolygon | GeoMultiPolygon;

const fail = (code: string, message_tr: string): { ok: false; errors: ErrorDetail[] } => ({
  ok: false,
  errors: [{ code, message_tr }],
});

const samePosition = (a: readonly number[], b: readonly number[]): boolean => a[0] === b[0] && a[1] === b[1];

function toFeature(polygon: Polygon): Feature<GeoPolygon> {
  return turfPolygon(polygon.coordinates as number[][][]);
}

/**
 * Checks a drawn polygon: closed rings, at least 3 distinct corners, no self-intersection (turf.kinks),
 * and 1 m² < area < 50 000 m². Every error carries a Turkish message that tells the user how to fix the drawing.
 */
export function validatePolygon(polygon: Polygon, label = 'Çokgen'): Result<Polygon> {
  const rings = polygon?.coordinates;
  if (!Array.isArray(rings) || rings.length === 0 || !Array.isArray(rings[0])) {
    return fail('POLYGON_EMPTY', `${label} boş. Haritada en az 3 köşe işaretleyin.`);
  }
  for (const ring of rings) {
    if (ring.length < 2 || !samePosition(ring[0]!, ring[ring.length - 1]!)) {
      return fail('POLYGON_NOT_CLOSED', `${label} kapalı değil. Çizimi ilk köşeye tıklayarak bitirin.`);
    }
  }
  const outer = rings[0]!;
  const distinct = new Set(outer.slice(0, -1).map((p) => `${p[0]},${p[1]}`));
  if (outer.length < 4 || distinct.size < 3) {
    return fail(
      'POLYGON_TOO_FEW_VERTICES',
      `${label} en az 3 farklı köşe içermeli (şu an ${distinct.size}). Eksik köşeleri ekleyerek yeniden çizin.`,
    );
  }

  let feature: Feature<GeoPolygon>;
  try {
    feature = toFeature(polygon);
  } catch {
    return fail('POLYGON_INVALID', `${label} geçerli bir çokgen değil. Çizimi silip yeniden çizin.`);
  }
  if (turfKinks(feature).features.length > 0) {
    return fail(
      'POLYGON_SELF_INTERSECTS',
      `${label} kendini kesiyor. Kenarlar birbirini kesmeyecek şekilde köşeleri sırayla (saat yönünde veya tersine) çizin.`,
    );
  }
  const areaM2 = turfArea(feature);
  if (!(areaM2 > MIN_POLYGON_AREA_M2)) {
    return fail('POLYGON_TOO_SMALL', `${label} alanı çok küçük (1 m² veya altı). Alanı daha geniş çizin.`);
  }
  if (!(areaM2 < MAX_POLYGON_AREA_M2)) {
    return fail(
      'POLYGON_TOO_LARGE',
      `${label} alanı pilot sınırını (50.000 m²) aşıyor. Daha küçük bir alan seçin veya alanı parçalara bölün.`,
    );
  }
  return { ok: true, value: polygon, warnings: [] };
}

/** Spherical area in m² (Turf). Assumes a polygon that passed validatePolygon. */
export function polygonAreaM2(polygon: Polygon | AreaGeometry): number {
  return turfArea(polygon as AreaGeometry);
}

/** Great-circle length in metres (Turf). Returns 0 for a degenerate line instead of throwing. */
export function lineLengthM(line: LineString): number {
  if (!line || !Array.isArray(line.coordinates) || line.coordinates.length < 2) return 0;
  return turfLength(turfLineString(line.coordinates as number[][]), { units: 'meters' });
}

/** Union of the given polygons (overlaps counted once), or null when the list is empty. */
function unionAll(polygons: Polygon[]): AreaGeometry | null {
  if (polygons.length === 0) return null;
  if (polygons.length === 1) return toFeature(polygons[0]!).geometry;
  const merged = turfUnion(featureCollection(polygons.map(toFeature)));
  return merged ? merged.geometry : null;
}

function intersectWith(a: AreaGeometry, b: AreaGeometry): AreaGeometry | null {
  const result = turfIntersect(featureCollection([{ type: 'Feature', properties: {}, geometry: a }, { type: 'Feature', properties: {}, geometry: b }]));
  return result ? result.geometry : null;
}

export interface ProtectedWithinSite {
  /** Protected area inside the site, overlaps counted once. */
  area_m2: number;
  /** The clipped protected geometry, or null when nothing of it lies in the site. */
  geometry: AreaGeometry | null;
  /** Protected area that lies outside the site and was cut away. */
  outside_m2: number;
}

/**
 * Merges the protected polygons with union (an overlap is counted once), clips the result to the site with intersect,
 * and warns when part of it lies outside the site. Every protected polygon is validated first.
 */
export function protectedAreaWithinSite(site: Polygon, protectedAreas: Polygon[]): Result<ProtectedWithinSite> {
  const siteCheck = validatePolygon(site, 'Saha çokgeni');
  if (!siteCheck.ok) return siteCheck;
  const errors: ErrorDetail[] = [];
  protectedAreas.forEach((p, i) => {
    const check = validatePolygon(p, `${i + 1}. korunan alan`);
    if (!check.ok) errors.push(...check.errors);
  });
  if (errors.length > 0) return { ok: false, errors };

  const merged = unionAll(protectedAreas);
  if (!merged) return { ok: true, value: { area_m2: 0, geometry: null, outside_m2: 0 }, warnings: [] };

  const mergedArea = turfArea(merged);
  const clipped = intersectWith(merged, toFeature(site).geometry);
  const insideArea = clipped ? turfArea(clipped) : 0;
  const outside = Math.max(0, mergedArea - insideArea);

  const warnings: string[] = [];
  if (outside > OVERFLOW_TOLERANCE_M2) {
    warnings.push(
      insideArea === 0
        ? 'Korunan alan sahanın tamamen dışında; hesaba katılmadı.'
        : `Korunan alanın yaklaşık ${formatM2(outside)} m²'lik kısmı saha dışında kaldı ve hesaptan çıkarıldı.`,
    );
  }
  return { ok: true, value: { area_m2: insideArea, geometry: clipped, outside_m2: outside }, warnings };
}

export interface CandidateArea {
  /** A(S) − A(S ∩ ⋃K): the site area minus the protected area inside it. */
  area_m2: number;
  /** The candidate geometry (site minus protected), or null when protection covers the whole site. */
  geometry: AreaGeometry | null;
  site_area_m2: number;
  protected_area_m2: number;
}

/** Polygon mode candidate area: site minus the merged, clipped protected areas. */
export function candidateAreaPolygon(site: Polygon, protectedAreas: Polygon[]): Result<CandidateArea> {
  const prot = protectedAreaWithinSite(site, protectedAreas);
  if (!prot.ok) return prot;

  const siteFeature = toFeature(site);
  const siteArea = turfArea(siteFeature);
  const protectedArea = Math.min(prot.value.area_m2, siteArea);
  const areaM2 = Math.max(0, siteArea - protectedArea);

  let geometry: AreaGeometry | null = siteFeature.geometry;
  if (prot.value.geometry) {
    const diff = turfDifference(
      featureCollection([siteFeature, { type: 'Feature', properties: {}, geometry: prot.value.geometry }]),
    );
    geometry = diff ? diff.geometry : null;
  }

  const warnings = [...prot.warnings];
  if (areaM2 <= OVERFLOW_TOLERANCE_M2) {
    geometry = null;
    warnings.push('Korunan alan sahanın tamamını kaplıyor; dönüşüm için aday alan yok.');
  }
  return {
    ok: true,
    value: { area_m2: areaM2, geometry, site_area_m2: siteArea, protected_area_m2: protectedArea },
    warnings,
  };
}

export interface Interval {
  start_m: number;
  end_m: number;
}

/** Sorts intervals and merges overlapping or touching ones. Empty or reversed intervals are dropped. */
export function mergeIntervals<T extends Interval>(intervals: readonly T[]): Interval[] {
  const sorted = intervals
    .filter((i) => Number.isFinite(i.start_m) && Number.isFinite(i.end_m) && i.end_m > i.start_m)
    .map((i) => ({ start_m: i.start_m, end_m: i.end_m }))
    .sort((a, b) => a.start_m - b.start_m || a.end_m - b.end_m);
  const merged: Interval[] = [];
  for (const current of sorted) {
    const last = merged[merged.length - 1];
    if (last && current.start_m <= last.end_m) last.end_m = Math.max(last.end_m, current.end_m);
    else merged.push({ ...current });
  }
  return merged;
}

/** Clips intervals to [0, length] and merges them. */
function clipAndMerge(lengthM: number, intervals: readonly Interval[]): Interval[] {
  return mergeIntervals(
    intervals.map((i) => ({ start_m: Math.max(0, i.start_m), end_m: Math.min(lengthM, i.end_m) })),
  );
}

/** L_e = L − merged obstacle length. Obstacles are clipped to the line first. */
export function effectiveLength(lengthM: number, intervals: readonly Interval[]): number {
  const blocked = clipAndMerge(lengthM, intervals).reduce((sum, i) => sum + (i.end_m - i.start_m), 0);
  return Math.max(0, lengthM - blocked);
}

/** Lengths of the free stretches between obstacles along a line of the given length. */
export function freeSegments(lengthM: number, intervals: readonly Interval[]): number[] {
  const segments: number[] = [];
  let cursor = 0;
  for (const i of clipAndMerge(lengthM, intervals)) {
    if (i.start_m > cursor) segments.push(i.start_m - cursor);
    cursor = Math.max(cursor, i.end_m);
  }
  if (lengthM > cursor) segments.push(lengthM - cursor);
  return segments;
}

/** The free stretches themselves (start and end along the line), in order. */
export function freeIntervals(lengthM: number, intervals: readonly Interval[]): Interval[] {
  const out: Interval[] = [];
  let cursor = 0;
  for (const i of clipAndMerge(lengthM, intervals)) {
    if (i.start_m > cursor) out.push({ start_m: cursor, end_m: i.start_m });
    cursor = Math.max(cursor, i.end_m);
  }
  if (lengthM > cursor) out.push({ start_m: cursor, end_m: lengthM });
  return out;
}

/**
 * Planting positions along the line: in each free stretch the first plant stands at the end clearance and the rest
 * follow every `spacingM`. The count always equals plantingCount for the same stretches.
 */
export function plantingPositions(lengthM: number, intervals: readonly Interval[], endClearanceM: number, spacingM: number | null): number[] | null {
  if (spacingM === null || !(spacingM > 0)) return null;
  const out: number[] = [];
  for (const seg of freeIntervals(lengthM, intervals)) {
    const usable = seg.end_m - seg.start_m - 2 * endClearanceM;
    if (usable < 0) continue;
    const n = Math.floor(usable / spacingM + 1e-9) + 1;
    for (let k = 0; k < n; k++) out.push(Math.round((seg.start_m + endClearanceM + k * spacingM) * 100) / 100);
  }
  return out;
}

export interface CorridorCandidate {
  /** Conservative candidate strip width: max(0, min width − pedestrian clear width − buffer). Used by scenarios. */
  width_m: number;
  /** Optimistic upper bound from the widest measurement. Shown only, never used in scenarios. */
  upper_width_m: number;
}

/** Candidate planting strip width for a corridor (docs/plan.md, corridor step 4). */
export function corridorCandidate(
  minWidthM: number,
  maxWidthM: number,
  params: Pick<DesignParams, 'pedestrian_clear_m' | 'buffer_m'>,
): CorridorCandidate {
  const reserved = params.pedestrian_clear_m + params.buffer_m;
  const width = Math.max(0, minWidthM - reserved);
  const upper = Math.max(width, Math.max(minWidthM, maxWidthM) - reserved);
  return { width_m: width, upper_width_m: upper };
}

/**
 * Number of plants along free stretches: per stretch floor((ℓ − 2c) / s) + 1, or 0 when the stretch is shorter than
 * both end clearances. Unknown spacing (null) gives null, never an invented count.
 */
export function plantingCount(
  segmentLengthsM: number | readonly number[],
  endClearanceM: number,
  spacingM: number | null,
): number | null {
  if (spacingM === null || !(spacingM > 0)) return null;
  const segments = typeof segmentLengthsM === 'number' ? [segmentLengthsM] : segmentLengthsM;
  let total = 0;
  for (const length of segments) {
    const usable = length - 2 * endClearanceM;
    if (usable < 0) continue;
    // Small epsilon so 8 / 2 never becomes 3.9999… because of floating point.
    total += Math.floor(usable / spacingM + 1e-9) + 1;
  }
  return total;
}

/** Formats m² for Turkish messages (comma decimal, one decimal place). */
function formatM2(value: number): string {
  return value.toFixed(1).replace('.', ',');
}
