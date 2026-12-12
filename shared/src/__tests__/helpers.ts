import { destination, point } from '@turf/turf';
import type { LineString, Polygon, Position } from '../schemas.js';

/** Origin near Istanbul (Fatih). */
export const ORIGIN: Position = [28.98, 41.0];

/** Position dx metres east and dy metres north of the origin, built from geodesic metre offsets. */
export function offset(dx: number, dy: number, origin: Position = ORIGIN): Position {
  let p = point(origin);
  if (dx !== 0) p = destination(p, Math.abs(dx), dx > 0 ? 90 : -90, { units: 'meters' });
  if (dy !== 0) p = destination(p, Math.abs(dy), dy > 0 ? 0 : 180, { units: 'meters' });
  return p.geometry.coordinates as Position;
}

/** Axis-aligned rectangle from metre offsets (x0, y0)–(x1, y1), closed ring. */
export function rect(x0: number, y0: number, x1: number, y1: number): Polygon {
  const ring = [offset(x0, y0), offset(x1, y0), offset(x1, y1), offset(x0, y1)];
  return { type: 'Polygon', coordinates: [[...ring, ring[0]!]] };
}

/** Line from metre offsets. */
export function line(...pts: [number, number][]): LineString {
  return { type: 'LineString', coordinates: pts.map(([x, y]) => offset(x, y)) };
}

/** True when actual is within ±tolerance (fraction) of expected. */
export const within = (actual: number, expected: number, tolerance: number): boolean =>
  Math.abs(actual - expected) <= Math.abs(expected) * tolerance;
