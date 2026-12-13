import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMapTilerTileJson, type HealthResponse } from '../api';

const sentinel: HealthResponse = {
  ok: true, satellite_configured: true, satellite_tile_url: 'https://tiles.example/{z}/{y}/{x}.jpg',
  satellite_attribution: 'EOX Sentinel-2 CC BY-NC-SA 4.0', satellite_max_native_zoom: 14,
};
// Intentionally fake public credential, never a real account key.
const satelliteUrl = 'https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=test-only';
const hybridUrl = 'https://api.maptiler.com/maps/hybrid-v4/tiles.json?key=test-only';
const metadata = {
  tiles: ['https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=test-only'],
  minzoom: 0, maxzoom: 20, attribution: '© MapTiler © imagery provider', scheme: 'xyz',
};
const configured: HealthResponse = {
  ...sentinel, maptiler: {
    satellite: { tilejson_url: satelliteUrl, tile_size: 512 },
    hybrid: { tilejson_url: hybridUrl, tile_size: 512 },
  },
};
beforeEach(() => vi.resetModules());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('MapTiler metadata API boundary', () => {
  it('requests only the approved TileJSON endpoint, with a deadline and without cookies', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(metadata)));
    vi.stubGlobal('fetch', fetch);
    await expect(getMapTilerTileJson(satelliteUrl)).resolves.toEqual(metadata);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(satelliteUrl, { signal: expect.any(AbortSignal), credentials: 'omit' });
  });
  it.each([
    'https://evil.example/tiles/satellite-v2/tiles.json?key=test-only',
    'http://api.maptiler.com/tiles/satellite-v2/tiles.json',
    'https://api.maptiler.com.evil.example/tiles/satellite-v2/tiles.json',
    'https://user:secret@api.maptiler.com/tiles/satellite-v2/tiles.json',
    'https://api.maptiler.com/tiles/other/tiles.json',
    'https://api.maptiler.com/maps/hybrid-v4/style.json',
  ])('does not fetch unapproved URL %s', async (url) => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(getMapTilerTileJson(url)).rejects.toThrow('yapılandırması geçersiz');
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 429, 500])('hides the URL and response body on HTTP %s', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('secret response', { status })));
    await expect(getMapTilerTileJson(satelliteUrl)).rejects.toThrow('MapTiler katmanına erişilemiyor.');
  });
});

describe('TileJSON to Leaflet configuration', () => {
  it('uses the metadata URL, provider credit and source zoom rather than invented settings', async () => {
    const { mapTilerLayer } = await import('../map/baseLayers');
    expect(mapTilerLayer(metadata, 'satellite', 512)).toMatchObject({
      id: 'maptiler-satellite', tileUrl: metadata.tiles[0], tileSize: 512, zoomOffset: -1,
      minZoom: 1, maxNativeZoom: 21, maxZoom: 22,
    });
    const attribution = mapTilerLayer(metadata, 'satellite', 512)!.attribution;
    expect(attribution).toContain('imagery provider');
    expect(attribution).toContain('https://www.maptiler.com/copyright/');
    expect(attribution).toContain('© OpenStreetMap contributors');
  });
  it('supports 256px without a zoom offset and updated tileset versions from metadata', async () => {
    const { mapTilerLayer } = await import('../map/baseLayers');
    expect(mapTilerLayer({ ...metadata, tiles: [metadata.tiles[0]!.replace('satellite-v2', 'satellite-v4')], maxzoom: 19 }, 'satellite', 256))
      .toMatchObject({ tileSize: 256, zoomOffset: 0, minZoom: 0, maxNativeZoom: 19 });
  });
  it('supports rendered hybrid raster tiles, not vector styles', async () => {
    const { mapTilerLayer } = await import('../map/baseLayers');
    expect(mapTilerLayer({ ...metadata, tiles: ['https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}.jpg?key=test-only'] }, 'hybrid', 512))
      .toMatchObject({ id: 'maptiler-hybrid', name: 'MapTiler Hybrid (uydu + etiketler)' });
    expect(mapTilerLayer(metadata, 'hybrid', 512)).toBeNull();
    expect(mapTilerLayer({ ...metadata, tileSize: 256 }, 'satellite', 512)).toBeNull();
    expect(mapTilerLayer({ ...metadata, tilesize: 512 }, 'satellite', 256)).toBeNull();
  });
  it.each([
    null, {}, { ...metadata, maxzoom: null }, { ...metadata, maxzoom: 1.5 }, { ...metadata, maxzoom: 25 },
    { ...metadata, minzoom: 22 }, { ...metadata, scheme: 'tms' }, { ...metadata, attribution: '' },
    { ...metadata, tiles: ['https://evil.example/{z}/{x}/{y}.jpg'] },
    { ...metadata, tiles: ['https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.pbf'] },
    { ...metadata, tiles: ['https://api.maptiler.com/tiles/satellite-v2/1/2/3.jpg'] },
    { ...metadata, tiles: ['not a URL'] },
  ])('rejects incomplete or unsafe metadata %#', async (invalid) => {
    const { mapTilerLayer } = await import('../map/baseLayers');
    expect(mapTilerLayer(invalid, 'satellite', 512)).toBeNull();
  });
});

describe('shared base layer catalog and failover', () => {
  it('works without MapTiler and makes no external metadata requests', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const { loadBaseLayers } = await import('../map/baseLayers');
    const result = await loadBaseLayers(sentinel);
    expect(result.layers.map((layer) => layer.id)).toEqual(['osm', 'sentinel']);
    expect(result.layers[1]).toMatchObject({ maxNativeZoom: 14, tileSize: 256, zoomOffset: 0 });
    expect(result.warning).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect((await loadBaseLayers({ ok: true })).layers.map((layer) => layer.id)).toEqual(['osm']);
  });
  it('prioritizes high-detail satellite, offers hybrid, and never fetches tiles in advance', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(url === hybridUrl
      ? { ...metadata, tiles: ['https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}.jpg?key=test-only'] } : metadata)));
    vi.stubGlobal('fetch', fetch);
    const { loadBaseLayers } = await import('../map/baseLayers');
    const result = await loadBaseLayers(configured);
    expect(result.layers.map((layer) => layer.id)).toEqual(['maptiler-satellite', 'maptiler-hybrid', 'osm', 'sentinel']);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([satelliteUrl, hybridUrl]);
  });
  it.each([401, 403, 429, 500])('falls back without rejecting when metadata returns %s', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status })));
    const { loadBaseLayers } = await import('../map/baseLayers');
    const result = await loadBaseLayers(configured);
    expect(result.layers.map((layer) => layer.id)).toEqual(['osm', 'sentinel']);
    expect(result.warning).toContain('MapTiler');
  });
  it('handles offline, timeout, malformed JSON and invalid metadata', async () => {
    const { loadBaseLayers } = await import('../map/baseLayers');
    for (const fetch of [
      vi.fn().mockRejectedValue(new TypeError('offline')),
      vi.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError')),
      vi.fn().mockImplementation(async () => new Response('not JSON')),
      vi.fn().mockImplementation(async () => new Response('{}')),
    ]) {
      vi.stubGlobal('fetch', fetch);
      const result = await loadBaseLayers(configured);
      expect(result.layers.map((layer) => layer.id)).toEqual(['osm', 'sentinel']);
      expect(result.warning).not.toBeNull();
    }
  });
  it('shares a single health/metadata request across mounts', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(url === '/api/health' ? configured : metadata)));
    vi.stubGlobal('fetch', fetch);
    const { getBaseLayers } = await import('../map/baseLayers');
    const first = getBaseLayers();
    expect(getBaseLayers()).toBe(first);
    await first;
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('keeps OSM available when health is offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const { getBaseLayers } = await import('../map/baseLayers');
    expect(await getBaseLayers()).toMatchObject({ layers: [{ id: 'osm' }], warning: expect.any(String) });
  });
  it('disables both MapTiler styles after tile failure, then Sentinel-2, without retry loops', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify(metadata))));
    const { loadBaseLayers, failBaseLayer, availableBaseLayers } = await import('../map/baseLayers');
    const { layers } = await loadBaseLayers(configured);
    const first = failBaseLayer(layers, 'maptiler-satellite');
    expect(first.layers.map((layer) => layer.id)).toEqual(['osm', 'sentinel']);
    expect(first.fallback?.id).toBe('sentinel');
    expect(availableBaseLayers(layers)).toEqual(first.layers);
    expect(failBaseLayer(layers, 'sentinel').fallback?.id).toBe('osm');
    expect(failBaseLayer(layers, 'osm')).toEqual({ layers: [], fallback: null });
  });
});
