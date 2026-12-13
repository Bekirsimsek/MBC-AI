import { expect, it } from 'vitest';
import { mapSources } from '../map/mapLayers';
import { SATELLITE_TILE_URL } from '@urban2053/shared';

const satellite = {
  tile_url: 'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=fixture',
  tile_size: 512 as const, maxzoom: 22, attribution: '© Source <img>',
};

it('matches Leaflet zoom to raster size and escapes source credits', () => {
  const hybrid = { ...satellite, tile_size: 256 as const, maxzoom: 19,
    tile_url: 'https://api.maptiler.com/maps/hybrid-v4/256/{z}/{x}/{y}.png?key=fixture' };
  const sources = mapSources({ ok: true, maptiler: { satellite, hybrid } });
  expect(sources.satellite).toMatchObject({ zoomOffset: -1, maxNativeZoom: 23, tileSize: 512 });
  expect(sources.satellite?.attribution).toContain('&lt;img&gt;');
  expect(sources.hybrid).toMatchObject({ zoomOffset: 0, maxNativeZoom: 19, tileSize: 256 });
  expect(sources.sentinel?.tileUrl).toBe(SATELLITE_TILE_URL);
});

it('rejects missing keys, wrong hosts and incomplete metadata', () => {
  for (const change of [{ tile_url: satellite.tile_url.replace('?key=fixture', '') },
    { tile_url: satellite.tile_url.replace('api.maptiler.com', 'example.org') },
    { attribution: '' }, { maxzoom: NaN }]) {
    expect(mapSources({ ok: true, maptiler: { satellite: { ...satellite, ...change } } }).satellite).toBeNull();
  }
  expect(mapSources({ ok: false }).sentinel).toBeNull();
  expect(mapSources({ ok: true, satellite_configured: true }).sentinel?.tileUrl).toBe(SATELLITE_TILE_URL);
});
