import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import { AnalysisSchema, streetPlan, type Analysis, type StreetPlan } from '@urban2053/shared';
import { CrossSection, afterBands } from '../results/CrossSection';
import { OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from '../map/mapLayers';

const street = () => AnalysisSchema.parse(structuredClone(streetFixture)) as Analysis;
const plan = (over: Partial<StreetPlan> = {}): StreetPlan => ({
  length_m: 20, fill: 'trees', trees_m: [1, 9], pit_m: 1, obstacles: [], plant_name: null, basis: 'test', bike_note: null,
  bands: [{ kind: 'property', width_m: 0.25, label: '' }, { kind: 'walk', width_m: 1.8, label: '' }, { kind: 'strip', width_m: 1.45, label: '' }, { kind: 'road', width_m: 5, label: '' }],
  ...over,
});

describe('kesit ve kuş bakışı plan aynı hesaptan', () => {
  it('draws the after row from the plan bands, widths unchanged', () => {
    const bands = afterBands(plan());
    expect(bands.map((b) => [b.label, b.width_m])).toEqual([['Bina', null], ['Bina önü payı', 0.25], ['Yürüme alanı', 1.8], ['Yeşil şerit', 1.45], ['Yol', null]]);
  });

  it('drops zero-width bands and names a paving strip', () => {
    expect(afterBands(plan({ bands: [{ kind: 'walk', width_m: 2, label: '' }, { kind: 'strip', width_m: 0, label: '' }, { kind: 'road', width_m: null, label: '' }] })).map((b) => b.label))
      .toEqual(['Bina', 'Yürüme alanı', 'Yol']);
    expect(afterBands(plan({ fill: 'paving' }))[3]!.label).toBe('Su geçiren şerit');
  });

  it('shows the same strip width as the bird\'s-eye plan for the fixture street', () => {
    const a = street();
    const p = streetPlan(a);
    const html = renderToString(<CrossSection analysis={a} />).replaceAll('<!-- -->', '');
    if (!p) { expect(html).toContain('Kaldırım kesiti'); return; }
    for (const b of p.bands.filter((x) => x.kind !== 'road' && (x.width_m ?? 0) > 0)) {
      expect(html).toContain(String(b.width_m).replace('.', ','));
    }
  });
});

describe('harita katmanları', () => {
  it('never zooms OSM past what the tile server serves, and keeps the attribution', () => {
    expect(OSM_MAX_ZOOM).toBe(19);
    expect(OSM_ATTRIBUTION).toBe('© OpenStreetMap contributors');
    expect(OSM_TILE_URL).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  });
  it('uses the OSM zoom limit even if health advertises a lower resolution image', async () => {
    const { loadBaseLayers } = await import('../map/layerCatalog');
    const { layers } = await loadBaseLayers({
      ok: true, satellite_configured: true, satellite_tile_url: 'https://tiles.example/{z}/{y}/{x}.jpg', satellite_max_native_zoom: 14,
    });
    expect(layers).toMatchObject([{ id: 'osm', tileUrl: OSM_TILE_URL, maxNativeZoom: 19, maxZoom: 19 }]);
  });
  it.each(['satellite', 'hybrid'] as const)('keeps the native MapTiler %s zoom independent of Sentinel-2', async (kind) => {
    const { mapTilerLayer } = await import('../map/layerCatalog');
    const path = kind === 'satellite' ? 'tiles/satellite-v2' : 'maps/hybrid-v4';
    const layer = mapTilerLayer({
      tiles: ['https://api.maptiler.com/' + path + '/{z}/{x}/{y}.jpg?key=test-only'],
      attribution: '© imagery provider', maxzoom: 20,
    }, kind, 512);
    expect(layer).toMatchObject({ maxNativeZoom: 21, maxZoom: 22 });
    expect(layer?.name).not.toMatch(/Sentinel-2|10 m/);
  });
});

describe('bisiklet yolu planda ve karşılaştırmada', () => {
  const withRoad = (road: number): Analysis => {
    const a = street();
    return { ...a, measurements: [...a.measurements.filter((m) => m.key !== 'sidewalk_width_min'),
      { key: 'road_width', value: road, unit: 'm', method: 'field', source: 'Saha ölçümü', uncertainty: null, conflict_with: [] }] };
  };

  it('draws the bicycle path and its safety strip on a wide street', async () => {
    const { StreetPlanSvg } = await import('../results/StreetPlanSvg');
    const html = renderToString(<StreetPlanSvg analysis={withRoad(20)} />).replaceAll('<!-- -->', '');
    expect(html).toContain('Bisiklet yolu');
    expect(html).toContain('Emniyet şeridi');
    expect(html).toContain('Bisiklet yolu önerilir');
    expect(afterBands(streetPlan(withRoad(20))!).map((b) => b.label)).toContain('Bisiklet yolu');
  });

  it('explains why a narrow street gets no bicycle path', async () => {
    const { StreetPlanSvg } = await import('../results/StreetPlanSvg');
    const html = renderToString(<StreetPlanSvg analysis={withRoad(12)} />).replaceAll('<!-- -->', '');
    expect(html).toContain('Bisiklet yolu önerilmedi');
    expect(html).not.toContain('Emniyet şeridi');
  });
});
