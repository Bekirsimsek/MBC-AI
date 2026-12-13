import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OSM_LAYER, mapTilerLayer, type BaseLayer } from '../map/baseLayers';

const state = vi.hoisted(() => ({ catalog: null as { layers: BaseLayer[]; warning: string | null } | null, zoom: 18 }));
vi.mock('../map/useSatelliteLayer', () => ({ useSatelliteLayer: () => state.catalog }));
vi.mock('leaflet', () => ({ DomEvent: { disableClickPropagation: vi.fn(), disableScrollPropagation: vi.fn() } }));
vi.mock('react-leaflet', () => ({
  LayersControl: Object.assign(({ children }: { children: ReactNode }) => <div>{children}</div>, {
    BaseLayer: ({ checked, name, children }: { checked: boolean; name: string; children: ReactNode }) =>
      <div data-selected={checked} data-layer={name}>{children}</div>,
  }),
  TileLayer: ({ tileSize, zoomOffset, maxNativeZoom, keepBuffer, detectRetina, updateWhenIdle, updateWhenZooming }: Record<string, unknown>) =>
    <span data-settings={JSON.stringify({ tileSize, zoomOffset, maxNativeZoom, keepBuffer, detectRetina, updateWhenIdle, updateWhenZooming })} />,
  useMapEvents: () => ({ getZoom: () => state.zoom }),
}));
import { BaseLayers } from '../map/MapBaseLayers';

const highDetail = mapTilerLayer({
  tiles: ['https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=test-only'],
  attribution: '© imagery provider', maxzoom: 20,
}, 'satellite', 512)!;
beforeEach(() => { state.catalog = null; state.zoom = 18; });

describe('shared map base layer UI', () => {
  it('shows a loading state before mounting tiles', () => {
    const html = renderToString(<BaseLayers />);
    expect(html).toContain('Harita katmanları yükleniyor');
    expect(html).not.toContain('data-settings');
  });
  it('hides MapTiler without configuration and keeps OSM available', () => {
    state.catalog = { layers: [OSM_LAYER], warning: null };
    const html = renderToString(<BaseLayers />);
    expect(html).toContain('data-selected="true" data-layer="OpenStreetMap"');
    expect(html).not.toContain('MapTiler logosu');
  });
  it('checks exactly one default high-detail layer and displays the linked free-plan logo', () => {
    state.catalog = { layers: [highDetail, OSM_LAYER], warning: null };
    const html = renderToString(<BaseLayers />);
    expect(html.match(/data-selected="true"/g)).toHaveLength(1);
    expect(html).toContain('data-selected="true" data-layer="MapTiler Satellite');
    expect(html).toContain('https://api.maptiler.com/resources/logo.svg');
    expect(html).toContain('href="https://www.maptiler.com/"');
    expect(html).toContain('MapTiler logosu');
    expect(html).toContain('yerel ayrıntı düzeyi değişebilir');
    expect(html).toContain('sınır kadastro parseli değildir');
    expect(html).toContain('&quot;tileSize&quot;:512');
    expect(html).toContain('&quot;zoomOffset&quot;:-1');
    expect(html).toContain('&quot;keepBuffer&quot;:0');
    expect(html).toContain('&quot;detectRetina&quot;:false');
    expect(html).toContain('&quot;updateWhenIdle&quot;:true');
    expect(html).toContain('&quot;updateWhenZooming&quot;:false');
  });
  it('labels digital overzoom, without advertising additional detail', () => {
    state.catalog = { layers: [highDetail], warning: null };
    state.zoom = 22;
    expect(renderToString(<BaseLayers />)).toContain('Dijital yakınlaştırma; ek görüntü ayrıntısı sağlamaz.');
    state.zoom = 21;
    expect(renderToString(<BaseLayers />)).not.toContain('Dijital yakınlaştırma');
  });
  it('exposes fallback warnings as text in an accessible live status', () => {
    state.catalog = { layers: [OSM_LAYER], warning: 'MapTiler kullanılamıyor.' };
    const html = renderToString(<BaseLayers />);
    expect(html).toContain('role="status" aria-live="polite"');
    expect(html).toContain('MapTiler kullanılamıyor.');
    expect(html).not.toContain('MapTiler logosu');
  });
});
