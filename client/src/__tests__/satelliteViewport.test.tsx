import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Polygon } from '@urban2053/shared';
import { mapTilerLayer, OSM_LAYER } from '../map/layerCatalog';
import { useSatelliteLayer } from '../map/useSatelliteLayer';
import { SatelliteFigure } from '../results/SatelliteFigure';
import { satelliteViewport } from '../results/satelliteViewport';

vi.mock('../map/useSatelliteLayer', () => ({ useSatelliteLayer: vi.fn() }));

const satellite = (size: 256 | 512, maxzoom = 20, minzoom = 0) => mapTilerLayer({
  tiles: ['https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}?key=test-only'],
  attribution: '&copy; Imagery', scheme: 'xyz', maxzoom, minzoom,
}, 'satellite', size)!;
const hybrid = mapTilerLayer({
  tiles: ['https://api.maptiler.com/maps/hybrid-v4/{z}/{x}/{y}.jpg?key=test-only'],
  attribution: 'MapTiler', maxzoom: 20,
}, 'hybrid', 512)!;
const site: Polygon = { type: 'Polygon', coordinates: [
  [[34.05, 37.5], [34.051, 37.5], [34.051, 37.501], [34.05, 37.501], [34.05, 37.5]],
  [[34.0502, 37.5002], [34.0502, 37.5003], [34.0503, 37.5003], [34.0502, 37.5002]],
] };

describe('MapTiler Satellite lot preview', () => {
  it.each([256, 512] as const)('keeps both rings aligned to the actual %i px XYZ source', size => {
    const view = satelliteViewport(site, satellite(size))!;
    expect(view.tiles.length).toBeGreaterThan(0);
    expect(view.tiles.length).toBeLessThanOrEqual(16);
    expect(new Set(view.tiles.map(t => t.url)).size).toBe(view.tiles.length);
    expect(view.rings).toHaveLength(2);
    for (const tile of view.tiles) {
      expect(tile.url).toMatch(/^https:\/\/api\.maptiler\.com\/tiles\/satellite-v2\/\d+\/\d+\/\d+\?key=test-only$/);
      expect(tile.x).toBeLessThan(view.width);
      expect(tile.y).toBeLessThan(view.height);
      expect(tile.x + size).toBeGreaterThan(0);
      expect(tile.y + size).toBeGreaterThan(0);
    }
    const first = view.tiles[0]!;
    const [z, col, row] = new URL(first.url).pathname.split('/').slice(-3).map(Number) as [number, number, number];
    expect(z).toBeLessThanOrEqual(20);
    const world = size * 2 ** z;
    // Independent slippy-map projection into the mosaic, including the inner exclusion.
    site.coordinates.forEach((ring, i) => ring.forEach(([lon, lat], j) => {
      const x = world * (lon / 360 + .5) - col * size + first.x;
      const y = world * (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 - row * size + first.y;
      const point = view.rings[i]![j]!;
      expect(Math.abs(point[0]! - x)).toBeLessThanOrEqual(1);
      expect(Math.abs(point[1]! - y)).toBeLessThanOrEqual(1);
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
      expect(x).toBeLessThan(view.width);
      expect(y).toBeLessThan(view.height);
    }));
    expect(view.rings[0]![0]![1]! - view.rings[0]![2]![1]!).toBeGreaterThan(view.height * .7);
  });

  it('uses the source zoom limit instead of the digital Leaflet zoom', () => {
    const view = satelliteViewport(site, satellite(512, 14))!;
    expect(view.tiles.every(t => t.url.includes('satellite-v2/14/'))).toBe(true);
  });

  it('refuses an oversize lot or a minimum zoom requiring excessive tiles', () => {
    const large: Polygon = { type: 'Polygon', coordinates: [[[34, 37], [35, 37], [35, 38], [34, 37]]] };
    expect(satelliteViewport(large, satellite(512))).toBeNull();
    expect(satelliteViewport(site, satellite(256, 24, 24))).toBeNull();
  });

  it('only mounts Satellite, including with OSM selected by default and Hybrid present', () => {
    vi.mocked(useSatelliteLayer).mockReturnValue({ layers: [OSM_LAYER, hybrid, satellite(512)], warning: null });
    const html = renderToStaticMarkup(<SatelliteFigure polygon={site}>EOX</SatelliteFigure>);
    expect(html).toContain('<canvas');
    expect(html).toContain('MapTiler Satellite');
    expect(html).not.toContain('test-only');
    expect(html).not.toContain('EOX');
  });

  it('falls back to the actual analysis image without using Hybrid or OSM as satellite data', () => {
    vi.mocked(useSatelliteLayer).mockReturnValue({ layers: [OSM_LAYER, hybrid], warning: null });
    expect(satelliteViewport(site, hybrid)).toBeNull();
    expect(satelliteViewport(site, OSM_LAYER)).toBeNull();
    const html = renderToStaticMarkup(<SatelliteFigure polygon={site}>EOX</SatelliteFigure>);
    expect(html).toContain('Sentinel-2 görüntüsü gösteriliyor');
    expect(html).toContain('EOX');
    expect(html).not.toContain('<canvas');
  });
});
