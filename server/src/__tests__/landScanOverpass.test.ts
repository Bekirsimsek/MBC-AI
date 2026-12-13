import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyScanFeatures } from '@urban2053/shared';
import { cacheKey, writeCache } from '../services/cache.js';
import { createElevationSource, createScanMapSource, parseScanFeatures, scanQuery } from '../services/landScan.js';
import { DEFAULT_OVERPASS_URL } from '../services/overpass.js';

const city = { west: 28.975, east: 28.977, south: 41.033, north: 41.035 };
const regional = 'https://ovp.dresel.systems/api/interpreter';
const custom = 'https://private.test/interpreter?key=secret';
const geometry = [[28.976, 41.034], [28.9762, 41.034], [28.9762, 41.0342], [28.976, 41.0342], [28.976, 41.034]]
  .map(([lon, lat]) => ({ lon, lat }));
const way = { type: 'way', tags: { building: 'yes' }, geometry };
const ok = () => Response.json({ elements: [way] });
const empty = () => Response.json({ elements: [] });
const fetcher = vi.fn<typeof fetch>();
let directory: string;
const log = vi.fn<(message: string) => void>();
const source = (url = DEFAULT_OVERPASS_URL, timeoutMs = 40_000) => createScanMapSource('contact', url, { directory, fetcher, log, timeoutMs });
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'land-overpass-'));
  fetcher.mockReset();
  log.mockClear();
});
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

describe('land scan provider and cache isolation', () => {
  it('uses Dresel for Turkey and only global providers outside the regional box', async () => {
    fetcher.mockImplementation(async () => ok());
    await source()(city);
    await source()({ ...city, west: -74, east: -73.998 });
    expect(fetcher.mock.calls.map(c => c[0])).toEqual([regional, 'https://overpass.private.coffee/api/interpreter']);
  });

  it('verifies an empty regional extract with full global coverage and caches only the verified result', async () => {
    fetcher.mockResolvedValueOnce(empty()).mockResolvedValueOnce(ok());
    expect((await source()(city))?.built_areas).toHaveLength(1);
    expect((await source()(city))?.built_areas).toHaveLength(1);
    expect(fetcher.mock.calls.map(c => c[0])).toEqual([regional, DEFAULT_OVERPASS_URL]);
    for (const [, init] of fetcher.mock.calls) {
      const query = new URLSearchParams(String(init?.body)).get('data');
      expect(query).toContain('relation["landuse"]');
      expect(query).toContain('relation["natural"="wood"]');
    }
  });

  it('does not certify unknown land use when both providers return zero elements', async () => {
    fetcher.mockImplementation(async () => empty());
    expect(await source()(city)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(await readdir(directory)).toEqual([]);
  });

  it('isolates custom endpoints even on failure and refuses redirects', async () => {
    fetcher.mockResolvedValueOnce(new Response(null, { status: 307, headers: { location: regional } })).mockResolvedValueOnce(ok());
    expect(await source(custom)(city)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]).toMatchObject([custom, { redirect: 'error' }]);
  });

  it('ignores legacy cache, separates providers, and coalesces identical concurrent requests', async () => {
    await writeCache(directory, 'land-scan-map-v1-' + cacheKey('41.033000,28.975000,41.035000,28.977000'), emptyScanFeatures());
    fetcher.mockImplementation(async () => ok());
    const load = source();
    const results = await Promise.all([load(city), load({ ...city }), load(city)]);
    expect(results.every(r => r?.built_areas.length === 1)).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await source(custom)(city);
    await source()(city);
    expect(fetcher.mock.calls.map(c => c[0])).toEqual([regional, custom]);
    expect(await readdir(directory)).toHaveLength(3);
  });

  it('does not cache a failed single flight, and recovers on the next request', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ remark: 'incomplete', elements: [way] })).mockResolvedValueOnce(ok());
    const load = source(custom);
    expect(await Promise.all([load(city), load(city)])).toEqual([null, null]);
    expect(await readdir(directory)).toEqual([]);
    expect((await load(city))?.built_areas).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('reserves time for a global attempt, including the minimum start interval in the total budget', async () => {
    fetcher.mockImplementation(async (_url, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason), { once: true });
    }));
    expect(await source(DEFAULT_OVERPASS_URL, 80)(city)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]![1]?.signal?.aborted).toBe(true);
    expect(log.mock.calls.flat().join(' ')).toMatch(/timeout/i);
  });

  it('deducts elapsed time from the fallback deadline and does not retry authorization failures', async () => {
    let clock = 10000;
    const now = vi.spyOn(Date, 'now').mockImplementation(() => clock);
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    try {
      fetcher.mockImplementationOnce(async () => { clock += 15000; throw new DOMException('slow', 'TimeoutError'); })
        .mockResolvedValueOnce(ok());
      expect((await source()(city))?.built_areas).toHaveLength(1);
      expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([16000, 25000]);
      fetcher.mockResolvedValueOnce(new Response(null, { status: 403 }));
      expect(await source()({ ...city, east: 28.978 })).toBeNull();
      expect(fetcher).toHaveBeenCalledTimes(3);
    } finally { now.mockRestore(); timeout.mockRestore(); }
  });

  it('redacts land scan elevation failures as well', async () => {
    fetcher.mockResolvedValueOnce(new Response('secret body', { status: 503 })).mockRejectedValueOnce(new Error(custom));
    const elevation = createElevationSource(fetcher, custom, directory, 1000, log);
    for (let i = 0; i < 2; i++) expect(await elevation([{ lat: 41, lon: 29 }])).toBeNull();
    expect(log.mock.calls.flat().join(' ')).not.toMatch(/secret|private\.test/);
  });

  it('logs status, safe provider, category and duration without leaking request or response details', async () => {
    fetcher.mockResolvedValueOnce(new Response('secret response', { status: 504 }))
      .mockResolvedValueOnce(Response.json({ elements: [way], remark: 'runtime error secret' }))
      .mockRejectedValueOnce(new TypeError('private.test?key=secret'));
    for (let i = 0; i < 3; i++) expect(await source(custom)(city)).toBeNull();
    const text = log.mock.calls.flat().join(' ');
    expect(text).toMatch(/custom.*HTTP 504.*\d+ ms/);
    expect(text).toContain('HTTP 200');
    expect(text).not.toMatch(/secret|private\.test|41\.033|contact/);
  });
});

describe('full Overpass data only', () => {
  it.each([
    ['HTML', () => new Response('<html>secret</html>', { headers: { 'content-type': 'text/html' } })],
    ['XML', () => new Response('<?xml version="1.0"?>', { headers: { 'content-type': 'application/xml' } })],
    ['invalid JSON', () => new Response('{secret')],
    ['missing elements', () => Response.json({})],
    ['partial HTTP', () => Response.json({ elements: [way] }, { status: 206 })],
    ['partial content', () => Response.json({ elements: [way] }, { headers: { 'content-range': 'bytes 0-1/3' } })],
    ['partial flag', () => Response.json({ partial: true, elements: [way] })],
    ['remark', () => Response.json({ remark: 'incomplete', elements: [way] })],
    ['error', () => Response.json({ error: 'failed', elements: [way] })],
  ] as const)('rejects %s without caching', async (_label, reply) => {
    fetcher.mockImplementation(async () => reply());
    expect(await source(custom)(city)).toBeNull();
    expect(await readdir(directory)).toEqual([]);
    expect(log.mock.calls.flat().join(' ')).not.toContain('secret');
  });

  it('rejects individual corrupt elements instead of silently trimming or skipping them', () => {
    const outer = { role: 'outer', geometry };
    const relation = { type: 'relation', tags: { landuse: 'forest' } };
    const node = { type: 'node', tags: { natural: 'spring' }, lat: 41, lon: 29 };
    for (const bad of [null, {}, { ...node, lat: NaN }, { ...node, lon: 181 }, { ...node, lat: -91 },
      { ...way, geometry: [...geometry, null] }, { ...way, geometry: geometry.slice(0, -1) },
      { ...way, geometry: [geometry[0], geometry[2], geometry[1], geometry[3], geometry[0]] },
      { ...way, geometry: Array(4).fill(geometry[0]) }, { ...way, tags: { building: 1 } },
      { ...relation, members: [] }, { ...relation, members: [outer, { ...outer, role: 'inner' }] },
      { ...relation, members: [{ role: 'outer', geometry: geometry.slice(1) }] }]) {
      expect(parseScanFeatures({ elements: [way, bad] })).toBeNull();
    }
  });

  it('keeps reduced queries out of the production fallback sequence', async () => {
    expect(scanQuery(city, 'light')).not.toContain('relation["landuse"]');
    fetcher.mockImplementation(async () => new Response(null, { status: 504 }));
    expect(await source()(city)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [, init] of fetcher.mock.calls) expect(new URLSearchParams(String(init?.body)).get('data')).toContain('relation["landuse"]');
  });
});
