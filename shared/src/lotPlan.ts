import type { Analysis, PlantCandidate, Position } from './schemas.js';

/**
 * Tree layout for a vacant lot: the drawn polygon in local metres and a square planting grid at the tree's catalog
 * spacing, kept half a spacing away from the lot edge and from areas to keep. The spacing is the sourced street-tree
 * spacing; the square grid and the edge distance are prototype assumptions (said so on screen).
 */
export type XY = [number, number];
export interface LotLayout {
  outline: XY[];
  holes: XY[][];
  width_m: number;
  height_m: number;
  trees: XY[];
  spacing_m: number;
}

const EARTH_M_PER_DEG = 111_320;
/** Drawing precision: a tree up to 2 % closer than half a spacing to an edge still counts. */
const EDGE_TOLERANCE = 0.98;

function toLocal(ring: Position[], lat0: number, lon0: number): XY[] {
  const k = Math.cos((lat0 * Math.PI) / 180) * EARTH_M_PER_DEG;
  return ring.map(([lon, lat]) => [(lon - lon0) * k, (lat - lat0) * EARTH_M_PER_DEG]);
}

function inside(p: XY, ring: XY[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function distToRing(p: XY, ring: XY[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i]!;
    const [bx, by] = ring[i + 1]!;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy)));
  }
  return best;
}

/** Grid positions along one axis, centred in [min, max], at least `margin` from both ends. */
function axis(min: number, max: number, spacing: number, margin: number): number[] {
  const span = max - min - 2 * margin;
  if (span < -1e-9) return [];
  const n = Math.floor(Math.max(0, span) / spacing + 1e-9) + 1;
  const start = min + (max - min - (n - 1) * spacing) / 2;
  return Array.from({ length: n }, (_, i) => start + i * spacing);
}

/** Lot layout for one tree spacing; null when the analysis is not a drawn lot or the spacing is unknown. */
export function lotLayout(analysis: Analysis, spacingM: number | null): LotLayout | null {
  const site = analysis.geometry?.site;
  if (analysis.mode !== 'polygon' || !site || site.type !== 'Polygon' || spacingM === null || !(spacingM > 0)) return null;
  const ring0 = site.coordinates[0]!;
  const lon0 = Math.min(...ring0.map((p) => p[0]));
  const lat0 = Math.min(...ring0.map((p) => p[1]));
  const outline = toLocal(ring0, lat0, lon0);
  const holes = (analysis.geometry?.protected ?? []).map((poly) => toLocal(poly.coordinates[0]!, lat0, lon0));
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const margin = spacingM / 2;
  const trees: XY[] = [];
  for (const y of axis(minY, maxY, spacingM, margin)) {
    for (const x of axis(minX, maxX, spacingM, margin)) {
      const p: XY = [x, y];
      if (!inside(p, outline) || distToRing(p, outline) < margin * EDGE_TOLERANCE) continue;
      if (holes.some((h) => inside(p, h) || distToRing(p, h) < margin * EDGE_TOLERANCE)) continue;
      trees.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    }
  }
  return { outline, holes, width_m: maxX - minX, height_m: maxY - minY, trees, spacing_m: spacingM };
}

/** How many of a tree fit the lot on its catalog spacing (null: spacing unknown, or not a lot). */
export function lotTreeCount(analysis: Analysis, plant: Pick<PlantCandidate, 'spacing_m'>): number | null {
  return lotLayout(analysis, plant.spacing_m)?.trees.length ?? null;
}

export const LOT_GRID_NOTE_TR =
  'Kare dikim düzeni: ağaçlar katalogdaki dikim aralığıyla dizildi, alan kenarından ve dokunulmayacak yerlerden yarım aralık uzak tutuldu. Aralık sokak ağacı kaynağından; kare düzen prototip varsayımıdır, sahada uyarlanır.';
