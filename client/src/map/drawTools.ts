import {
  computeMeasurements,
  DESIGN_PARAM_DEFAULTS,
  validatePolygon,
  type DesignParams,
  type ExcludedInterval,
  type FieldMeasurement,
  type GeometryMode,
  type LineString,
  type Measurement,
  type Polygon,
  type SiteGeometry,
} from '@urban2053/shared';
import type { LatLng, LatLngLiteral } from 'leaflet';

let layerCounter = 0;

/** Unique layer id. crypto.randomUUID only exists in secure contexts (https, localhost), not on http://<LAN IP>. */
export function createLayerId(): string {
  layerCounter += 1;
  const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : null;
  return uuid ?? `layer-${Date.now().toString(36)}-${layerCounter}`;
}

/** Obstacle rows that are complete and valid; unfinished rows never reach the preview or the server. */
export function validObstacles(rows: readonly ObstacleDraft[]): ExcludedInterval[] {
  return rows
    .filter((row) => Number.isFinite(row.start_m) && Number.isFinite(row.end_m) && row.start_m >= 0 && row.end_m > row.start_m && row.reason.trim() !== '')
    .map((row) => ({ start_m: row.start_m, end_m: row.end_m, reason: row.reason.trim() }));
}

export type DrawRole = 'corridor-site' | 'corridor-section' | 'corridor-road' | 'polygon-site' | 'polygon-protected';

export type DrawnGeometry = {
  id: string;
  role: DrawRole;
  geometry: LineString | Polygon;
};

export type ObstacleDraft = { start_m: number; end_m: number; reason: string };

export function positionFromLatLng(point: LatLng | LatLngLiteral): [number, number] {
  return [point.lng, point.lat];
}

export function lineStringFromLatLngs(points: LatLng[] | LatLngLiteral[]): LineString {
  return { type: 'LineString', coordinates: points.map(positionFromLatLng) };
}

export function polygonFromLatLngs(rings: LatLng[][] | LatLngLiteral[][]): Polygon {
  return { type: 'Polygon', coordinates: rings.map((ring) => ring.map(positionFromLatLng)) };
}

export function geometryForMode(
  mode: GeometryMode,
  layers: readonly DrawnGeometry[],
  excludedIntervals: readonly ExcludedInterval[],
  /** A tape-measured narrowest sidewalk width makes cross-sections optional (field > map priority). */
  hasFieldWidth = false,
): { geometry: SiteGeometry | null; error: string | null } {
  const sites = layers.filter((layer) => layer.role === `${mode}-site`);
  if (sites.length > 1) {
    return {
      geometry: null,
      error: mode === 'corridor'
        ? 'Birden fazla merkez çizgisi var. Fazla olanı "Sil" aracıyla kaldırın.'
        : 'Birden fazla saha sınırı var. Fazla olanı "Sil" aracıyla kaldırın.',
    };
  }
  const site = sites[0];
  if (!site) {
    return { geometry: null, error: mode === 'corridor' ? 'Önce merkez çizgisini çizin.' : 'Önce saha sınırını çizin.' };
  }

  if (mode === 'corridor') {
    if (site.geometry.type !== 'LineString') return { geometry: null, error: 'Merkez çizgisi geçersiz.' };
    const sections = layers
      .filter((layer) => layer.role === 'corridor-section' && layer.geometry.type === 'LineString')
      .map((layer) => layer.geometry as LineString);
    if (sections.length < 2 && !hasFieldWidth) {
      return { geometry: null, error: 'Koridor için en az 2 enkesit çizgisi çizin veya en dar kaldırım genişliğini saha ölçüsü olarak girin.' };
    }
    const roadSections = layers
      .filter((layer) => layer.role === 'corridor-road' && layer.geometry.type === 'LineString')
      .map((layer) => layer.geometry as LineString);
    return {
      geometry: { site: site.geometry, sections, protected: [], excluded_intervals: [...excludedIntervals], ...(roadSections.length > 0 ? { road_sections: roadSections } : {}) },
      error: null,
    };
  }

  if (site.geometry.type !== 'Polygon') return { geometry: null, error: 'Saha sınırı geçersiz.' };
  const siteCheck = validatePolygon(site.geometry, 'Saha sınırı');
  if (!siteCheck.ok) return { geometry: null, error: siteCheck.errors[0]?.message_tr ?? 'Saha sınırı geçersiz.' };
  const protectedAreas = layers
    .filter((layer) => layer.role === 'polygon-protected' && layer.geometry.type === 'Polygon')
    .map((layer) => layer.geometry as Polygon);
  for (const [index, protectedArea] of protectedAreas.entries()) {
    const check = validatePolygon(protectedArea, `${index + 1}. korunan alan`);
    if (!check.ok) return { geometry: null, error: check.errors[0]?.message_tr ?? 'Korunan alan geçersiz.' };
  }
  return { geometry: { site: site.geometry, sections: [], protected: protectedAreas, excluded_intervals: [] }, error: null };
}

export function previewMeasurements(
  mode: GeometryMode,
  geometry: SiteGeometry | null,
  params: DesignParams = DESIGN_PARAM_DEFAULTS,
  fieldMeasurements: readonly FieldMeasurement[] = [],
) {
  if (!geometry) return null;
  return computeMeasurements(geometry, mode, params, [...fieldMeasurements]);
}

/** Turns a saved geometry back into drawn layers, so going back to the drawing step shows what was saved. */
export function layersFromGeometry(mode: GeometryMode, geometry: SiteGeometry | null | undefined): DrawnGeometry[] {
  if (!geometry) return [];
  if (mode === 'corridor') {
    if (geometry.site.type !== 'LineString') return [];
    return [
      { id: createLayerId(), role: 'corridor-site', geometry: geometry.site },
      ...geometry.sections.map((section) => ({ id: createLayerId(), role: 'corridor-section' as const, geometry: section })),
      ...(geometry.road_sections ?? []).map((road) => ({ id: createLayerId(), role: 'corridor-road' as const, geometry: road })),
    ];
  }
  if (geometry.site.type !== 'Polygon') return [];
  return [
    { id: createLayerId(), role: 'polygon-site', geometry: geometry.site },
    ...geometry.protected.map((area) => ({ id: createLayerId(), role: 'polygon-protected' as const, geometry: area })),
  ];
}

/** Saved obstacle intervals back into editable rows. */
export function obstaclesFromGeometry(geometry: SiteGeometry | null | undefined): ObstacleDraft[] {
  return (geometry?.excluded_intervals ?? []).map((item) => ({ start_m: item.start_m, end_m: item.end_m, reason: item.reason }));
}

const FIELD_INPUT_KEYS = ['sidewalk_width_min', 'sidewalk_width_max', 'road_width'] as const;

/** Tape values the server already stored (method "field"), so going back to the drawing step does not lose them. */
export function fieldFromSaved(measurements: readonly Measurement[]): FieldMeasurement[] {
  return measurements
    .filter((m) => m.method === 'field' && m.value !== null && (FIELD_INPUT_KEYS as readonly string[]).includes(m.key))
    .map((m) => ({ key: m.key, value: m.value as number, unit: m.unit, note: 'Kullanıcı saha ölçümü' }));
}
