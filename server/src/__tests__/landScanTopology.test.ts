import { expect, it } from 'vitest';
import { pointInRing, polygonAreaM2, scanLand, type Position, type ScanFeatures } from '@urban2053/shared';
import { parseScanFeatures } from '../services/landScan.js';

// Synthetic 1 km square, ten rows and columns. Test area against shared's spherical measure.
const point = (x: number, y: number): Position => [30 + x / 111_195, y / 111_195];
const square = (x: number, y: number, size: number) =>
  [point(x, y), point(x + size, y), point(x + size, y + size), point(x, y + size), point(x, y)];
const geometry = (r: Position[]) => r.map(([lon, lat]) => ({ lon, lat }));
const member = (role: string, ring: Position[], ref?: number) => ({ type: 'way', role, geometry: geometry(ring), ref });
const relation = (members: unknown[], tags: Record<string, string> = { landuse: 'forest' }) =>
  ({ type: 'relation', tags: { type: 'multipolygon', ...tags }, members });
const outer = square(100, 100, 800), hole = square(300, 300, 400);
const members = [member('inner', hole), member('outer', outer)];
const area = (ring: Position[]) => polygonAreaM2({ type: 'Polygon', coordinates: [ring] });
const sum = (rings: Position[][]) => rings.reduce((total, r) => total + area(r), 0);

function parse(...elements: unknown[]) {
  const features = parseScanFeatures({ elements });
  expect(features).not.toBeNull();
  return features!;
}

function cells(features: ScanFeatures) {
  const bbox = { west: 30, south: 0, east: point(1000, 0)[0], north: point(0, 1000)[1] };
  const scan = scanLand({ bbox, features, elevations: Array(100).fill(10), climate: null });
  if (!scan.ok) throw new Error('Invalid grid');
  return scan.value.cells;
}

it('subtracts a forest clearing once and preserves unrelated building, farm and stream data', () => {
  const f = parse(relation(members),
    { type: 'way', tags: { building: 'yes' }, geometry: geometry(square(320, 320, 10)) },
    { type: 'way', tags: { landuse: 'farmland' }, geometry: geometry(square(500, 500, 100)) },
    { type: 'way', tags: { waterway: 'stream' }, geometry: geometry([point(0, 0),point(100, 0)]) });
  expect(sum(f.forest_areas)).toBeCloseTo(area(outer) - area(hole), 3);
  expect(f.forest_areas.some(r => pointInRing(point(500, 500), r))).toBe(false);
  expect(f.built_areas).toHaveLength(1);
  expect(f.farm_areas).toHaveLength(1);
  expect(f.water_lines).toHaveLength(1);
});

it('classifies only the wooded cells as existing forest', () => {
  const grid = cells(parse(relation(members)));
  expect(grid.filter(c => c.existing === 'forest')).toHaveLength(48);
  expect(grid[22]).toMatchObject({ forest_share: 1, class: 'unsuitable', existing: 'forest' });
  expect(grid[44]).toMatchObject({ forest_share: 0, class: 'trees', existing: null });
});

it('keeps a lake island dry and measures to its shore, not a synthetic edge', () => {
  const f = parse(relation(members, { natural: 'water' }));
  expect(sum(f.water_areas)).toBeCloseTo(area(outer) - area(hole), 3);
  const grid = cells(f);
  expect(grid[22]).toMatchObject({ water_share: 1, class: 'unsuitable', water_distance_m: 0 });
  expect(grid[44]).toMatchObject({ water_share: 0, class: 'agriculture', water_distance_m: 150 });
});

it('joins unordered and reversed parts for both roles, with multiple disjoint shells', () => {
  const other = square(915, 10, 60);
  const f = parse(relation([
    member('outer', outer.slice(1, 4).reverse()), member('inner', hole.slice(0, 3)),
    member('outer', other), member('outer', outer.slice(0, 2)), member('inner', hole.slice(2).reverse()),
    member('outer', outer.slice(3)),
  ]));
  expect(sum(f.forest_areas)).toBeCloseTo(area(outer) - area(hole) + area(other), 3);
  expect(f.forest_areas.some(r => pointInRing(point(920, 20), r))).toBe(true);
});

it('does not refill a courtyard with the separately returned outer way', () => {
  const f = parse({ type: 'way', id: 81, tags: { building: 'yes' }, geometry: geometry(outer) },
    relation([member('outer', outer, 81), member('inner', hole, 82)], { building: 'yes' }));
  expect(sum(f.built_areas)).toBeCloseTo(area(outer) - area(hole), 3);
  expect(cells(f)[44]).toMatchObject({ built_share: 0 });
});

it('assigns holes to their own shells and keeps a wooded island in a clearing', () => {
  const island = square(400, 400, 100), other = square(910, 10, 80), second = square(930, 30, 30);
  const f = parse(relation([...members, member('inner', second), member('outer', other), member('outer', island)]));
  expect(sum(f.forest_areas)).toBeCloseTo(area(outer) - area(hole) + area(island) + area(other) - area(second), 3);
  expect(cells(f)[54]).toMatchObject({ forest_share: 1, existing: 'forest' });
  expect(f.forest_areas.some(r => pointInRing(point(940, 40), r))).toBe(false);
});

it('rejects orphan, crossing, nested same-role and unclosed boundaries', () => {
  const shell = member('outer', outer);
  for (const invalid of [
    [member('inner', hole)], [shell, member('inner', square(910, 10, 30))],
    [shell, member('inner', square(800, 800, 200))], [shell, member('outer', hole)],
    [...members, member('inner', square(400, 400, 50))], [shell, member('inner', hole.slice(1))],
  ]) expect(parseScanFeatures({ elements: [relation(invalid)] })).toBeNull();
});
