import type { LineString, Position } from './schemas.js';

/**
 * Road width from the map: the distance between the building fronts on both sides of the drawn street line,
 * using OpenStreetMap building footprints. Pure and deterministic; the server only fetches the footprints.
 *
 * The line is sampled at several points; at each point a perpendicular ray goes out to each side until it meets a
 * building edge. The median of the samples that found buildings on both sides is the estimate. Front gardens and
 * forecourts count as road here, so the user can correct the value.
 */
export interface RoadWidthEstimate {
  /** Building to building, metres. */
  width_m: number;
  /** The cross-section line that gave the median, from building front to building front. */
  section: LineString;
  /** Samples with buildings found on both sides, out of samples_total. */
  samples_used: number;
  samples_total: number;
  min_m: number;
  max_m: number;
  certainty: 'low' | 'medium' | 'high';
}

/** Rays stop here: a building further than this on one side is not the street front. */
export const ROAD_WIDTH_SEARCH_M = 40;
const SAMPLE_FRACTIONS = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
const M_PER_DEG = 111_320;

type XY = [number, number];

function projector(origin: Position) {
  const k = Math.cos((origin[1] * Math.PI) / 180);
  return {
    to: (p: Position): XY => [(p[0] - origin[0]) * M_PER_DEG * k, (p[1] - origin[1]) * M_PER_DEG],
    from: (p: XY): Position => [origin[0] + p[0] / (M_PER_DEG * k), origin[1] + p[1] / M_PER_DEG],
  };
}

/** Distance along the ray from p in direction d (unit) to segment a–b, or null when they do not cross. */
function rayHit(p: XY, d: XY, a: XY, b: XY): number | null {
  const e: XY = [b[0] - a[0], b[1] - a[1]];
  const den = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(den) < 1e-12) return null;
  const w: XY = [a[0] - p[0], a[1] - p[1]];
  const t = (w[0] * e[1] - w[1] * e[0]) / den;
  const u = (w[0] * d[1] - w[1] * d[0]) / den;
  return t > 1e-6 && u >= 0 && u <= 1 ? t : null;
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

function pointAt(line: XY[], fraction: number): { p: XY; dir: XY } | null {
  const lengths = line.slice(1).map((b, i) => Math.hypot(b[0] - line[i]![0], b[1] - line[i]![1]));
  const total = lengths.reduce((s, l) => s + l, 0);
  if (total <= 0) return null;
  let left = total * fraction;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    if (len > 0 && left <= len) {
      const a = line[i]!;
      const b = line[i + 1]!;
      const dir: XY = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      return { p: [a[0] + dir[0] * left, a[1] + dir[1] * left], dir };
    }
    left -= len;
  }
  return null;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Estimates the building-to-building width along the street line. `buildings` are outer rings of building footprints
 * in WGS84 [lon, lat]. Returns null when no sample finds buildings on both sides.
 */
export function estimateRoadWidth(street: LineString, buildings: Position[][]): RoadWidthEstimate | null {
  const coords = street.coordinates;
  if (coords.length < 2) return null;
  const proj = projector(coords[Math.floor(coords.length / 2)]!);
  const line = coords.map(proj.to);
  const rings = buildings.filter((r) => r.length >= 4).map((r) => r.map(proj.to));
  const found: { width: number; a: XY; b: XY }[] = [];
  for (const fraction of SAMPLE_FRACTIONS) {
    const at = pointAt(line, fraction);
    if (!at) continue;
    if (rings.some((ring) => inside(at.p, ring))) continue; // the line runs through a building here: not the street
    const normal: XY = [-at.dir[1], at.dir[0]];
    const side = (s: 1 | -1): number | null => {
      const d: XY = [normal[0] * s, normal[1] * s];
      let best: number | null = null;
      for (const ring of rings) {
        for (let i = 0; i < ring.length - 1; i++) {
          const t = rayHit(at.p, d, ring[i]!, ring[i + 1]!);
          if (t !== null && t <= ROAD_WIDTH_SEARCH_M && (best === null || t < best)) best = t;
        }
      }
      return best;
    };
    const left = side(1);
    const right = side(-1);
    if (left === null || right === null) continue;
    found.push({
      width: left + right,
      a: [at.p[0] + normal[0] * left, at.p[1] + normal[1] * left],
      b: [at.p[0] - normal[0] * right, at.p[1] - normal[1] * right],
    });
  }
  if (found.length === 0) return null;
  const sorted = [...found].sort((x, y) => x.width - y.width);
  const median = sorted[Math.floor((sorted.length - 1) / 2)]!;
  const min = sorted[0]!.width;
  const max = sorted[sorted.length - 1]!.width;
  // Qualitative only: more agreeing samples give more confidence.
  const certainty = found.length >= 4 && max - min <= 3 ? 'high' : found.length >= 2 ? 'medium' : 'low';
  return {
    width_m: round2(median.width),
    section: { type: 'LineString', coordinates: [proj.from(median.a), proj.from(median.b)] },
    samples_used: found.length,
    samples_total: SAMPLE_FRACTIONS.length,
    min_m: round2(min),
    max_m: round2(max),
    certainty,
  };
}

/** Sidewalk and carriageway facts read from the street's own OpenStreetMap tags. */
export interface MapStreetFacts {
  street_name: string | null;
  /** Carriageway (vehicle road) width from the `width` tag, metres. */
  carriageway_m: number | null;
  /** Narrowest sidewalk width found, metres, and how it was found. */
  sidewalk_m: number | null;
  sidewalk_source: string | null;
  /** From the `sidewalk` tag. */
  has_sidewalk: 'yes' | 'no' | 'unknown';
}

export const SIDEWALK_TAG_SOURCE = 'OpenStreetMap kaldırım genişliği etiketi';
export const SIDEWALK_DERIVED_SOURCE = 'Haritadan tahmin edildi: (binadan binaya genişlik − taşıt yolu genişliği) ÷ 2';
const NON_ROAD = new Set(['footway', 'path', 'cycleway', 'steps', 'pedestrian', 'bridleway', 'corridor', 'construction', 'proposed']);

/** Metres from an OSM width value ("7", "7.5", "7 m"); other units and junk give null. */
export function parseOsmWidth(value: string | undefined): number | null {
  if (!value) return null;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(m)?\s*$/i.exec(value);
  if (!m) return null;
  const v = Number(m[1]!.replace(',', '.'));
  return v > 0 && v < 100 ? v : null;
}

function nearestSegment(p: XY, line: XY[]): { d: number; dir: XY | null } {
  let best = Infinity;
  let dir: XY | null = null;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const e: XY = [b[0] - a[0], b[1] - a[1]];
    const len2 = e[0] * e[0] + e[1] * e[1];
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / len2)) : 0;
    const d = Math.hypot(p[0] - a[0] - t * e[0], p[1] - a[1] - t * e[1]);
    if (d < best) { best = d; dir = len2 > 0 ? [e[0] / Math.sqrt(len2), e[1] / Math.sqrt(len2)] : null; }
  }
  return { d: best, dir };
}

/** A map way counts as the drawn street only when it runs within this angle of the drawn line (either direction). */
export const STREET_MATCH_MAX_ANGLE_DEG = 35;
/** ...and stays within this mean distance of it: half the building search, as for mapped sidewalks. */
export const STREET_MATCH_MAX_DISTANCE_M = ROAD_WIDTH_SEARCH_M / 2;
const MATCH_FRACTIONS = [0.25, 0.5, 0.75];

/**
 * How well a map way follows the drawn line: mean distance at three points along it, or null when it does not run
 * alongside (a cross street or a neighbouring street at an angle). At least two of the three points must be aligned.
 */
function matchDistance(samples: { p: XY; dir: XY }[], way: XY[]): number | null {
  if (way.length < 2 || samples.length === 0) return null;
  const cosMax = Math.cos((STREET_MATCH_MAX_ANGLE_DEG * Math.PI) / 180);
  let sum = 0;
  let aligned = 0;
  for (const s of samples) {
    const n = nearestSegment(s.p, way);
    sum += n.d;
    if (n.dir && Math.abs(n.dir[0] * s.dir[0] + n.dir[1] * s.dir[1]) >= cosMax - 1e-9) aligned++;
  }
  const mean = sum / samples.length;
  return aligned >= Math.min(2, samples.length) && mean <= STREET_MATCH_MAX_DISTANCE_M ? mean : null;
}

/**
 * Reads the street that runs alongside the drawn line (aligned within 35°, nearest on average): carriageway width, sidewalk tags, or a mapped sidewalk line's width.
 * Without a sidewalk width tag, and with both the building-to-building width and the carriageway width known, the
 * sidewalk is estimated as half of what the carriageway leaves; front gardens make this too wide.
 */
export function streetFactsFromMap(street: LineString, highways: { tags: Record<string, string>; coordinates: Position[] }[], roadWidthM: number | null): MapStreetFacts {
  const coords = street.coordinates;
  const empty: MapStreetFacts = { street_name: null, carriageway_m: null, sidewalk_m: null, sidewalk_source: null, has_sidewalk: 'unknown' };
  if (coords.length < 2) return empty;
  const proj = projector(coords[Math.floor(coords.length / 2)]!);
  const line = coords.map(proj.to);
  const samples = MATCH_FRACTIONS.map((f) => pointAt(line, f)).filter((x): x is { p: XY; dir: XY } => x !== null);
  if (samples.length === 0) return empty;
  // The nearest way at one point can be a cross street or the neighbour: only ways running alongside the line count.
  const ranked = highways
    .map((h) => ({ ...h, d: matchDistance(samples, h.coordinates.map(proj.to)) }))
    .filter((h): h is typeof h & { d: number } => h.d !== null)
    .sort((a, b) => a.d - b.d);
  const road = ranked.find((h) => !NON_ROAD.has(h.tags.highway ?? ''));
  const tags = road?.tags ?? {};
  const carriageway = parseOsmWidth(tags.width) ?? parseOsmWidth(tags['width:carriageway']);
  const sideTag = tags.sidewalk ?? tags['sidewalk:both'];
  const has: MapStreetFacts['has_sidewalk'] = sideTag === 'no' || sideTag === 'none' ? 'no'
    : ['both', 'left', 'right', 'separate', 'yes'].includes(sideTag ?? '') ? 'yes' : 'unknown';
  const tagged = ['sidewalk:both:width', 'sidewalk:left:width', 'sidewalk:right:width', 'sidewalk:width']
    .map((k) => parseOsmWidth(tags[k])).filter((v): v is number => v !== null);
  const mapped = ranked.filter((h) => h.tags.highway === 'footway' && h.tags.footway === 'sidewalk')
    .map((h) => parseOsmWidth(h.tags.width)).filter((v): v is number => v !== null);
  let sidewalk: number | null = null;
  let source: string | null = null;
  if (tagged.length || mapped.length) { sidewalk = Math.min(...tagged, ...mapped); source = SIDEWALK_TAG_SOURCE; }
  else if (carriageway !== null && roadWidthM !== null && (roadWidthM - carriageway) / 2 >= 0.5 && has !== 'no') {
    sidewalk = round2((roadWidthM - carriageway) / 2); source = SIDEWALK_DERIVED_SOURCE;
  }
  return { street_name: tags.name ?? null, carriageway_m: carriageway, sidewalk_m: sidewalk, sidewalk_source: source, has_sidewalk: has };
}
