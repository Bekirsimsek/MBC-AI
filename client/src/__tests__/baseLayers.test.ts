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
    const { mapTilerLayer } = await import('../map/layerCatalog');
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
    const { mapTilerLayer } = await import('../map/layerCatalog');
    expect(mapTilerLayer({ ...metadata, tiles: [metadata.tiles[0]!.replace('satellite-v2', 'satellite-v4')], maxzoom: 19 }, 'satellite', 256))
      .toMatchObject({ tileSize: 256, zoomOffset: 0, minZoom: 0, maxNativeZoom: 19 });
  });
  it('supports rendered hybrid raster tiles, not vector styles', async () => {
    const { mapTilerLayer } = await import('../map/layerCatalog');
    expect(mapTilerLayer({ ...metadata, tiles: ['https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}.jpg?key=test-only'] }, 'hybrid', 512))
      .toMatchObject({ id: 'maptiler-hybrid', name: 'Uydu - Varsayılan' });
    expect(mapTilerLayer(metadata, 'hybrid', 512)).toBeNull();
    expect(mapTilerLayer({ ...metadata, tileSize: 256 }, 'satellite', 512)).toBeNull();
    expect(mapTilerLayer({ ...metadata, tilesize: 512 }, 'satellite', 256)).toBeNull();
  });
  it.each([
    ['satellite', 'http://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}'],
    ['satellite', 'https://api.maptiler.com.example.org/tiles/satellite-v2/{z}/{x}/{y}'],
    ['satellite', 'https://user@api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}'],
    ['satellite', 'https://api.maptiler.com/tiles/other/{z}/{x}/{y}'],
    ['satellite', 'https://api.maptiler.com/tiles/satellite-v2/extra/{z}/{x}/{y}'],
    ['satellite', 'https://api.maptiler.com/tiles/satellite-v2/{z}/{y}/{x}'],
    ['satellite', 'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/0.jpg?y={y}'],
    ['hybrid', 'https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}'],
    ['hybrid', 'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}'],
  ] as const)('rejects invalid %s tile template %#', async (kind, template) => {
    const { mapTilerLayer } = await import('../map/layerCatalog');
    expect(mapTilerLayer({ ...metadata, tiles: [template] }, kind, 512)).toBeNull();
  });
  it.each([
    null, {}, { ...metadata, maxzoom: null }, { ...metadata, maxzoom: 1.5 }, { ...metadata, maxzoom: 25 },
    { ...metadata, minzoom: 22 }, { ...metadata, scheme: 'tms' }, { ...metadata, attribution: '' },
    { ...metadata, tiles: ['https://evil.example/{z}/{x}/{y}.jpg'] },
    { ...metadata, tiles: ['https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.pbf'] },
    { ...metadata, tiles: ['https://api.maptiler.com/tiles/satellite-v2/1/2/3.jpg'] },
    { ...metadata, tiles: ['not a URL'] },
  ])('rejects incomplete or unsafe metadata %#', async (invalid) => {
    const { mapTilerLayer } = await import('../map/layerCatalog');
    expect(mapTilerLayer(invalid, 'satellite', 512)).toBeNull();
  });
});

describe('shared base layer catalog and failover', () => {
  it('works without MapTiler and makes no external metadata requests', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const { loadBaseLayers } = await import('../map/layerCatalog');
    const result = await loadBaseLayers(sentinel);
    expect(result.layers.map((layer) => layer.id)).toEqual(['osm']);
    expect(result.layers[0]).toMatchObject({ name: 'Varsayılan', maxNativeZoom: 19, tileSize: 256, zoomOffset: 0 });
    expect(result.warning).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect((await loadBaseLayers({ ok: true })).layers.map((layer) => layer.id)).toEqual(['osm']);
  });
  it('loads extensionless 512px Satellite tiles alongside JPG Hybrid without rewriting either template', async () => {
    const satellite = 'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}?key=test-only';
    const hybrid = 'https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}.jpg?key=test-only';
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json({
      ...metadata, tileSize: 512, tiles: [url === satelliteUrl ? satellite : hybrid],
      attribution: '&copy; imagery provider',
    })));
    const { loadBaseLayers, displayTileUrl } = await import('../map/layerCatalog');
    const { layers, warning } = await loadBaseLayers(configured);
    expect(warning).toBeNull();
    expect(layers[1]).toMatchObject({ id: 'maptiler-hybrid', tileUrl: hybrid });
    expect(layers[2]).toMatchObject({
      id: 'maptiler-satellite', tileUrl: satellite, tileSize: 512, zoomOffset: -1,
      attribution: expect.stringContaining('© imagery provider'),
    });
    expect(displayTileUrl(layers[2]!, 2)).toBe(satellite);
  });
  it('lists OSM before hybrid and satellite, and never fetches tiles in advance', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(url === hybridUrl
      ? { ...metadata, tiles: ['https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}.jpg?key=test-only'] } : metadata)));
    vi.stubGlobal('fetch', fetch);
    const { loadBaseLayers } = await import('../map/layerCatalog');
    const result = await loadBaseLayers(configured);
    expect(result.layers.map((layer) => layer.id)).toEqual(['osm', 'maptiler-hybrid', 'maptiler-satellite']);
    expect(result.layers.map((layer) => layer.name)).toEqual(['Varsayılan', 'Uydu - Varsayılan', 'Uydu']);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([hybridUrl, satelliteUrl]);
    const { displayTileUrl, fallbackBaseLayer } = await import('../map/layerCatalog');
    const hybrid = result.layers[1]!;
    expect(displayTileUrl(hybrid, 2)).toContain('{y}@2x.jpg?key=test-only');
    expect(displayTileUrl(hybrid, 1)).toBe(hybrid.tileUrl);
    expect(displayTileUrl(result.layers[2]!, 2)).toBe(metadata.tiles[0]);
    expect(fallbackBaseLayer(result.layers, new Set(['maptiler-hybrid']))?.id).toBe('maptiler-satellite');
    expect(fallbackBaseLayer(result.layers, new Set(['maptiler-hybrid', 'maptiler-satellite']))?.id).toBe('osm');
  });
  it.each([401, 403, 429, 500])('falls back without rejecting when metadata returns %s', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status })));
    const { loadBaseLayers } = await import('../map/layerCatalog');
    const result = await loadBaseLayers(configured);
    expect(result.layers.map((layer) => layer.id)).toEqual(['osm']);
    expect(result.warning).toContain('MapTiler');
  });
  it('handles offline, timeout, malformed JSON and invalid metadata', async () => {
    const { loadBaseLayers } = await import('../map/layerCatalog');
    for (const fetch of [
      vi.fn().mockRejectedValue(new TypeError('offline')),
      vi.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError')),
      vi.fn().mockImplementation(async () => new Response('not JSON')),
      vi.fn().mockImplementation(async () => new Response('{}')),
    ]) {
      vi.stubGlobal('fetch', fetch);
      const result = await loadBaseLayers(configured);
      expect(result.layers.map((layer) => layer.id)).toEqual(['osm']);
      expect(result.warning).not.toBeNull();
    }
  });
  it('shares a single health/metadata request across mounts', async () => {
    const fetch = vi.fn().mockImplementation(async (url: string) => new Response(JSON.stringify(url === '/api/health' ? configured : metadata)));
    vi.stubGlobal('fetch', fetch);
    const { getBaseLayers } = await import('../map/layerCatalog');
    const first = getBaseLayers();
    expect(getBaseLayers()).toBe(first);
    await first;
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('keeps OSM available when health is offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const { getBaseLayers } = await import('../map/layerCatalog');
    expect(await getBaseLayers()).toMatchObject({ layers: [{ id: 'osm' }], warning: expect.any(String) });
  });
  it('ignores legacy tile settings even when the server still advertises Sentinel-2', async () => {
    const { loadBaseLayers, OSM_LAYER } = await import('../map/layerCatalog');
    const result = await loadBaseLayers(sentinel);
    expect(result.layers).toEqual([OSM_LAYER]);
    expect(result.layers.map((layer) => layer.tileUrl)).not.toContain(sentinel.satellite_tile_url);
    expect(OSM_LAYER).toMatchObject({ maxNativeZoom: 19, maxZoom: 19 });
  });

  it('falls back directly to OSM when only Hybrid is configured and its tiles fail', async () => {
    const tiles = ['https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}.jpg?key=test-only'];
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ...metadata, tiles })));
    const { loadBaseLayers, fallbackBaseLayer, OSM_LAYER } = await import('../map/layerCatalog');
    const { layers } = await loadBaseLayers({ ...sentinel, maptiler: { hybrid: configured.maptiler!.hybrid } });
    expect(layers.map((layer) => layer.id)).toEqual(['osm', 'maptiler-hybrid']);
    expect(fallbackBaseLayer(layers, new Set(['maptiler-hybrid']))).toBe(OSM_LAYER);
  });

  it('keeps every layer selectable after automatic failover and does not persist a session ban', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify(metadata))));
    const { loadBaseLayers, fallbackBaseLayer } = await import('../map/layerCatalog');
    const { layers } = await loadBaseLayers(configured);
    const before = layers.map((layer) => layer.id);
    const failed = new Set<typeof layers[number]['id']>(['maptiler-satellite']);
    expect(fallbackBaseLayer(layers, failed)?.id).toBe('osm');
    expect(before).toEqual(['osm', 'maptiler-satellite']);
    failed.add('osm');
    expect(fallbackBaseLayer(layers, failed)).toBeNull();
    expect(layers.map((layer) => layer.id)).toEqual(before);
    expect((await loadBaseLayers(configured)).layers.map((layer) => layer.id)).toEqual(before);
    failed.clear();
    failed.add('osm');
    expect(fallbackBaseLayer(layers, failed)?.id).toBe('maptiler-satellite');
  });
});

describe('completed visible tile batches', () => {
  it('does not fall back for an isolated missing tile', async () => {
    const { createTileLoadCycle, recordTileResult, shouldFallback } = await import('../map/layerCatalog');
    const cycle = createTileLoadCycle();
    recordTileResult(cycle, {}, false);
    expect(shouldFallback(cycle)).toBe(false);
    recordTileResult(cycle, {}, true);
    expect(shouldFallback(cycle)).toBe(false);
  });
  it('retains a partially loaded view even when several tiles fail', async () => {
    const { createTileLoadCycle, recordTileResult, shouldFallback } = await import('../map/layerCatalog');
    const cycle = createTileLoadCycle();
    for (let i = 0; i < 8; i++) recordTileResult(cycle, {}, false);
    recordTileResult(cycle, {}, true);
    expect(shouldFallback(cycle)).toBe(false);
  });
  it('falls back only when at least three distinct visible tiles fail and none load', async () => {
    const { createTileLoadCycle, recordTileResult, shouldFallback } = await import('../map/layerCatalog');
    const cycle = createTileLoadCycle();
    recordTileResult(cycle, {}, false);
    recordTileResult(cycle, {}, false);
    expect(shouldFallback(cycle)).toBe(false);
    recordTileResult(cycle, {}, false);
    expect(shouldFallback(cycle)).toBe(true);
  });
  it('does not count repeated errors for one tile as multiple tile failures', async () => {
    const { createTileLoadCycle, recordTileResult, shouldFallback } = await import('../map/layerCatalog');
    const cycle = createTileLoadCycle();
    const tile = {};
    for (let i = 0; i < 5; i++) recordTileResult(cycle, tile, false);
    expect(cycle.failed.size).toBe(1);
    expect(shouldFallback(cycle)).toBe(false);
  });
  it('recovers a failed tile and starts a new pan or retry batch without old failures', async () => {
    const { createTileLoadCycle, recordTileResult, shouldFallback } = await import('../map/layerCatalog');
    const cycle = createTileLoadCycle();
    const tile = {};
    recordTileResult(cycle, tile, false);
    recordTileResult(cycle, tile, true);
    expect(cycle.failed.size).toBe(0);
    expect(cycle.loaded.size).toBe(1);
    expect(shouldFallback(cycle)).toBe(false);
    const nextView = createTileLoadCycle();
    expect(nextView.loaded.size).toBe(0);
    expect(nextView.failed.size).toBe(0);
    expect(shouldFallback(nextView)).toBe(false);
  });
});

describe('MapTiler attribution from TileJSON', () => {
  it('shows entities as text and never turns an encoded tag into markup', async () => {
    const { safeAttribution } = await import('../map/layerCatalog');
    // TileJSON credits are HTML: entities are decoded once, then everything is escaped again, so &lt;img&gt; stays text.
    const text = safeAttribution('&copy; A & B © C &lt;img&gt;');
    expect(text).toBe('© A &amp; B © C &lt;img&gt;');
    expect(text).not.toContain('<img');
  });
  it('keeps https credit links and escapes any other markup', async () => {
    const { safeAttribution } = await import('../map/layerCatalog');
    const credit = '<a href="https://www.maptiler.com/copyright/" target="_blank">&copy; MapTiler</a> <a href="https://www.openstreetmap.org/copyright">© OSM</a>';
    expect(safeAttribution(credit)).toBe('<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener noreferrer">© MapTiler</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OSM</a>');
    const evil = safeAttribution('<img src=x onerror=alert(1)>Uydu <a href="javascript:alert(1)">x</a> <script>1</script>');
    expect(evil).not.toMatch(/<img|<script|javascript:|onerror/i);
    expect(evil).toContain('Uydu');
  });
});

describe('MapTiler credits are readable and not repeated', () => {
  it('shows entities as characters and adds MapTiler and OSM credits only once', async () => {
    const { mapTilerLayer, safeAttribution } = await import('../map/layerCatalog');
    expect(safeAttribution('&copy; A &amp; B &#169; &lt;b&gt;')).toBe('© A &amp; B © &lt;b&gt;');
    const layer = mapTilerLayer({ tiles: ['https://api.maptiler.com/maps/hybrid-v4/256/{z}/{x}/{y}.jpg?key=k'], maxzoom: 22,
      attribution: '<a href="https://www.maptiler.com/copyright/">&copy; MapTiler</a> <a href="https://www.openstreetmap.org/copyright">&copy; OpenStreetMap contributors</a>' }, 'hybrid', 256)!;
    expect(layer.attribution).not.toContain('&amp;copy;');
    expect(layer.attribution.match(/maptiler\.com\/copyright/g)).toHaveLength(1);
    expect(layer.attribution.match(/openstreetmap\.org\/copyright/g)).toHaveLength(1);
  });
});
