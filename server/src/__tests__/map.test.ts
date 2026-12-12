import type { AddressInfo } from 'node:net';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Position } from '@urban2053/shared';
import { createApp } from '../app.js';
import { buildingQuery, createBuildingSource, DEFAULT_OVERPASS_URL, parseStreetMapData, type StreetMapData } from '../services/overpass.js';

const LAT = 41, LON = 29, M_LAT = 1 / 111320, M_LON = 1 / (111320 * Math.cos((LAT * Math.PI) / 180));
const P = (x: number, y: number): Position => [LON + x * M_LON, LAT + y * M_LAT];
const box = (x: number, y: number, w: number, h: number): Position[] => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)];
const street = { type: 'LineString' as const, coordinates: [P(0, 0), P(60, 0)] };
const rows = [0, 15, 30, 45].flatMap((x) => [box(x, 6, 14, 10), box(x, -15, 14, 10)]);
const geom = (ring: Position[]) => ring.map(([lon, lat]) => ({ lat, lon }));
const overpassAnswer = { elements: [
  ...rows.map((r, i) => ({ type: 'way', id: i, tags: { building: 'yes' }, geometry: geom(r) })),
  { type: 'way', id: 99, tags: { highway: 'residential', name: 'Kale Sokak', width: '6' }, geometry: geom([P(-10, 0), P(70, 0)]) },
  { type: 'node', id: 1 },
] };

describe('Overpass street map data', () => {
  it('asks for buildings near the whole line and the street itself in one query', () => {
    const q = buildingQuery(street);
    const bounds = /way\["building"\]\(([^)]+)\)/.exec(q)![1]!.split(',').map(Number);
    expect(bounds).toHaveLength(4);
    // Compare to a 45 m buffer with sub-metre tolerance: shared bbox uses a different earth-radius approximation.
    expect(bounds[0]).toBeCloseTo(LAT - 45 * M_LAT, 5);
    expect(bounds[1]).toBeCloseTo(LON - 45 * M_LON, 5);
    expect(bounds[2]).toBeCloseTo(LAT + 45 * M_LAT, 5);
    expect(bounds[3]).toBeCloseTo(LON + 105 * M_LON, 5);
    expect(q).toContain('way["highway"](around:8,41.000000,29.000000,');
    expect(q).toContain('out tags geom qt;');
  });

  it('keeps building rings and street ways, and drops other elements', () => {
    const data = parseStreetMapData(overpassAnswer);
    expect(data.buildings).toHaveLength(8);
    expect(data.highways).toEqual([expect.objectContaining({ tags: { highway: 'residential', name: 'Kale Sokak', width: '6' } })]);
    expect(parseStreetMapData({ nope: true })).toEqual({ buildings: [], highways: [] });
  });

  it('sends one identified POST, caches it, and returns null on failure', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'overpass-'));
    const fetcher = vi.fn(async () => new Response(JSON.stringify(overpassAnswer)));
    const source = createBuildingSource('https://example.test/contact', 'https://overpass.test/api', fetcher as unknown as typeof fetch, dir);
    expect((await source(street))!.buildings).toHaveLength(8);
    expect((await source(street))!.highways).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://overpass.test/api');
    expect((init.headers as Record<string, string>)['User-Agent']).toBe('URBAN2053/0.1 (https://example.test/contact)');
    const failing = createBuildingSource('c', 'https://overpass.test/api', (async () => new Response('busy', { status: 429 })) as unknown as typeof fetch, await mkdtemp(join(tmpdir(), 'overpass-')));
    expect(await failing(street)).toBeNull();
  });

  it('falls back once on an overloaded endpoint, with an Accept header and a shared cache', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('busy', { status: 406 }))
      .mockResolvedValueOnce(Response.json(overpassAnswer));
    const logs: string[] = [];
    const source = createBuildingSource('contact', 'https://primary.test/api', fetcher, await mkdtemp(join(tmpdir(), 'overpass-')), 25_000,
      { fallbackUrls: ['https://mirror.test/api'], log: m => logs.push(m) });
    expect((await source(street))?.highways).toHaveLength(1);
    expect((await source(street))?.buildings).toHaveLength(8);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.map(c => c[0])).toEqual(['https://primary.test/api', 'https://mirror.test/api']);
    expect(fetcher.mock.calls[0]![1]?.headers).toMatchObject({ Accept: 'application/json', Referer: 'contact' });
    expect(logs.join(' ')).toContain('HTTP 406');
  });

  it('rejects partial and malformed responses and does not cache failures', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ elements: overpassAnswer.elements, remark: 'runtime error: Query timed out' }))
      .mockResolvedValueOnce(Response.json({ nope: true }))
      .mockResolvedValueOnce(Response.json(overpassAnswer));
    const logs: string[] = [];
    const source = createBuildingSource('contact', 'https://primary.test/api', fetcher, await mkdtemp(join(tmpdir(), 'overpass-')), 25_000,
      { fallbackUrls: ['https://mirror.test/api'], log: m => logs.push(m) });
    expect(await source(street)).toBeNull();
    expect(logs.filter(m => m.includes('incomplete'))).toHaveLength(2);
    expect((await source(street))?.buildings).toHaveLength(8);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('accepts a valid empty answer without trying a mirror or inventing widths', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ elements: [] }));
    const source = createBuildingSource('contact', 'https://primary.test/api', fetcher, await mkdtemp(join(tmpdir(), 'overpass-')), 25_000,
      { fallbackUrls: ['https://mirror.test/api'], log: () => {} });
    expect(await source(street)).toEqual({ buildings: [], highways: [] });
    expect(await source(street)).toEqual({ buildings: [], highways: [] });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not send custom endpoint requests to an unconfigured mirror', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => new Response('busy', { status: 503 }));
    const source = createBuildingSource('contact', 'https://custom.test/api', fetcher, await mkdtemp(join(tmpdir(), 'overpass-')), 25_000, { log: () => {} });
    expect(await source(street)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('retains global providers outside the Turkey region and falls back on timeout', async () => {
    const outside = { type: 'LineString' as const, coordinates: [[-74, 41], [-73.999, 41]] as Position[] };
    const fetcher = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'))
      .mockResolvedValueOnce(Response.json(overpassAnswer));
    const logs: string[] = [];
    const source = createBuildingSource('contact', DEFAULT_OVERPASS_URL, fetcher, await mkdtemp(join(tmpdir(), 'overpass-')), 45_000, { log: m => logs.push(m) });
    expect((await source(outside))?.buildings).toHaveLength(8);
    expect(fetcher.mock.calls.map(c => c[0])).toEqual(['https://overpass.private.coffee/api/interpreter', DEFAULT_OVERPASS_URL]);
    expect(new URLSearchParams(String(fetcher.mock.calls[0]![1]?.body)).get('data')).toContain('[timeout:20]');
    expect(logs.some(m => m.includes('TimeoutError'))).toBe(true);
    expect(logs.some(m => m.includes('OK') && m.includes('8 buildings'))).toBe(true);
  });

  it('uses the Europe extract first for Turkey and isolates custom provider caches', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'overpass-'));
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(overpassAnswer))
      .mockResolvedValueOnce(Response.json({ elements: [] }));
    const source = createBuildingSource('contact', DEFAULT_OVERPASS_URL, fetcher, dir);
    expect((await source(street))?.buildings).toHaveLength(8);
    expect((await source(street))?.highways).toHaveLength(1);
    const custom = createBuildingSource('contact', 'https://custom.test/api', fetcher, dir);
    expect(await custom(street)).toEqual({ buildings: [], highways: [] });
    expect(fetcher.mock.calls.map(c => c[0])).toEqual(['https://ovp.dresel.systems/api/interpreter', 'https://custom.test/api']);
  });

  it('checks an empty regional extract against the global provider before caching', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ elements: [] }))
      .mockResolvedValueOnce(Response.json(overpassAnswer));
    const source = createBuildingSource('contact', DEFAULT_OVERPASS_URL, fetcher, await mkdtemp(join(tmpdir(), 'overpass-')));
    expect((await source(street))?.buildings).toHaveLength(8);
    expect((await source(street))?.highways).toHaveLength(1);
    expect(fetcher.mock.calls.map(c => c[0])).toEqual(['https://ovp.dresel.systems/api/interpreter', DEFAULT_OVERPASS_URL]);
  });

  it('reports HTTP 200 HTML errors, status and elapsed time without leaking URLs or bodies', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<html>private error</html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
      .mockResolvedValueOnce(new Response('busy', { status: 502 }));
    const logs: string[] = [];
    const source = createBuildingSource('contact', 'https://custom.test/api?key=secret', fetcher,
      await mkdtemp(join(tmpdir(), 'overpass-')), 45_000, { fallbackUrls: [DEFAULT_OVERPASS_URL], log: m => logs.push(m) });
    expect(await source(street)).toBeNull();
    expect(logs.join(' ')).toMatch(/HTTP 200 unexpected HTML \(\d+ ms\)/);
    expect(logs.join(' ')).toMatch(/HTTP 502 request failed \(\d+ ms\)/);
    expect(logs.join(' ')).not.toMatch(/secret|private error|custom\.test|41\.000000/);
  });

  it('does not retry an invalid query on another provider', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => new Response('bad query', { status: 400 }));
    const source = createBuildingSource('contact', 'https://primary.test/api', fetcher, await mkdtemp(join(tmpdir(), 'overpass-')), 25_000,
      { fallbackUrls: ['https://mirror.test/api'], log: () => {} });
    expect(await source(street)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('POST /api/map/road-width', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let base: string;
  let data: StreetMapData | null = parseStreetMapData(overpassAnswer);
  beforeAll(async () => {
    server = createApp({ env: {}, buildings: async () => data }).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/map/road-width';
  });
  afterAll(() => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))));
  const post = (body: unknown) => fetch(base, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('returns the building-to-building width and the street facts', async () => {
    const response = await post({ street });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { road: { width_m: number }; street: unknown };
    expect(body.road.width_m).toBeCloseTo(11, 1);
    expect(body.street).toMatchObject({ street_name: 'Kale Sokak', carriageway_m: 6, sidewalk_m: 2.5 });
  });

  it('says when no buildings were found, when the map is down, and rejects bad lines', async () => {
    data = { buildings: [], highways: [] };
    expect(((await (await post({ street })).json()) as { road: unknown }).road).toBeNull();
    data = null;
    expect((await post({ street })).status).toBe(503);
    expect((await post({ street: { type: 'LineString', coordinates: [P(0, 0)] } })).status).toBe(400);
    expect((await post({ street: { type: 'LineString', coordinates: [P(0, 0), P(3000, 0)] } })).status).toBe(400);
  });
});
