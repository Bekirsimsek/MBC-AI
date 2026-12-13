import { polygon, tesselate } from '@turf/turf';
import { pointInRing, polygonAreaM2, validatePolygon, type Position } from '@urban2053/shared';

const key = ([x, y]: Position) => x + ',' + y;
const area = (ring: Position[]) => polygonAreaM2({ type: 'Polygon', coordinates: [ring] });

// No snapping: incomplete or branching chains do not define a unique boundary.
function assemble(paths: Position[][]): Position[][] | null {
  const rings: Position[][] = [];
  const ends = new Map<string, Position[][]>();
  const remaining = new Set<Position[]>();
  for (const path of paths) {
    const start = key(path[0]!), end = key(path.at(-1)!);
    if (start === end) { rings.push(path); continue; }
    remaining.add(path);
    for (const endpoint of [start, end]) {
      const neighbours = ends.get(endpoint) ?? [];
      neighbours.push(path);
      ends.set(endpoint, neighbours);
    }
  }
  for (const neighbours of ends.values()) if (neighbours.length !== 2) return null;
  for (const first of remaining) {
    remaining.delete(first);
    const ring = first.slice();
    const start = key(first[0]!);
    let end = key(first.at(-1)!);
    while (end !== start) {
      const next = ends.get(end)?.find(path => remaining.has(path));
      if (!next) return null;
      remaining.delete(next);
      const oriented = key(next[0]!) === end ? next : next.slice().reverse();
      for (let i = 1; i < oriented.length; i++) ring.push(oriented[i]!);
      end = key(ring.at(-1)!);
    }
    rings.push(ring);
  }
  return rings;
}

// Shared drawing limits apply to user lots, not to forests or small OSM structures.
export function validRing(ring: Position[]): boolean {
  const check = validatePolygon({ type: 'Polygon', coordinates: [ring] });
  return check.ok || check.errors.every(e => e.code === 'POLYGON_TOO_LARGE' ||
    (e.code === 'POLYGON_TOO_SMALL' && area(ring) > 0));
}

/** Convert OSM boundaries to the union of simple filled rings consumed by scanLand.
 * Each hole belongs to the smallest enclosing shell. An island inside a hole may
 * itself contain holes. Never connect disjoint shells with artificial water edges. */
export function scanRings(outer: Position[][], inner: Position[][]): Position[][] | null {
  const shells = assemble(outer), holes = assemble(inner);
  if (!shells?.length || !holes) return null;
  const rings = [...shells, ...holes];
  if (!rings.every(validRing)) return null;
  if (rings.length === 1) return shells;
  // Shared validation checks intersections between rings as well. Its area and
  // drawing-size checks assume a single shell and do not apply to this collection.
  const check = validatePolygon({ type: 'Polygon', coordinates: rings });
  if (!check.ok && check.errors.some(e => e.code === 'POLYGON_SELF_INTERSECTS')) return null;

  const boundaries = rings.map((ring, index) => ({
    ring, size: area(ring), hole: index >= shells.length, children: [] as Position[][],
  })).sort((a, b) => a.size - b.size);
  for (const boundary of boundaries) {
    const parent = boundaries.find(b => b.size > boundary.size && pointInRing(boundary.ring[0]!, b.ring));
    if (boundary.hole) {
      if (!parent || parent.hole) return null;
      parent.children.push(boundary.ring);
    } else if (parent && !parent.hole) return null;
  }

  const result: Position[][] = [];
  for (const { ring, hole, children } of boundaries) {
    if (hole) continue;
    if (!children.length) { result.push(ring); continue; }
    const shape = polygon([ring, ...children]);
    const triangles = tesselate(shape).features;
    const expected = polygonAreaM2(shape.geometry);
    let actual = 0;
    for (const triangle of triangles) {
      const vertices = triangle.geometry.coordinates[0] as Position[];
      actual += area(vertices);
      result.push(vertices);
    }
    // Earcut may emit partial output for invalid input. Never cache such coverage.
    if (!(expected > 0 && actual > 0) || Math.abs(actual - expected) > Math.max(1e-5, expected * 1e-8)) return null;
  }
  return result;
}
