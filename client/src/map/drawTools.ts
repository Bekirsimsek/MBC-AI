import {
  computeMeasurements,
  DESIGN_PARAM_DEFAULTS,
  validatePolygon,
  type DesignParams,
  type ExcludedInterval,
  type FieldMeasurement,
  type GeometryMode,
  type LineString,
  type Polygon,
  type SiteGeometry,
} from '@urban2053/shared';
import type { LatLng, LatLngLiteral } from 'leaflet';

export type DrawRole = 'corridor-site' | 'corridor-section' | 'polygon-site' | 'polygon-protected';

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
): { geometry: SiteGeometry | null; error: string | null } {
  const site = layers.find((layer) => layer.role === `${mode}-site`);
  if (!site) {
    return { geometry: null, error: mode === 'corridor' ? 'Önce merkez çizgisini çizin.' : 'Önce saha sınırını çizin.' };
  }

  if (mode === 'corridor') {
    if (site.geometry.type !== 'LineString') return { geometry: null, error: 'Merkez çizgisi geçersiz.' };
    const sections = layers
      .filter((layer) => layer.role === 'corridor-section' && layer.geometry.type === 'LineString')
      .map((layer) => layer.geometry as LineString);
    if (sections.length < 2) return { geometry: null, error: 'Koridor için en az 2 enkesit çizgisi gereklidir.' };
    return {
      geometry: { site: site.geometry, sections, protected: [], excluded_intervals: [...excludedIntervals] },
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
