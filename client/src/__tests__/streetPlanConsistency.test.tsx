import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import { AnalysisSchema, streetPlan, type Analysis, type StreetPlan } from '@urban2053/shared';
import { CrossSection, afterBands } from '../results/CrossSection';
import { HYBRID_OSM_OPACITY, OSM_ATTRIBUTION, OSM_MAX_ZOOM, SATELLITE_HYBRID_NAME, SATELLITE_NAME, satelliteZoomNote } from '../map/mapLayers';

const street = () => AnalysisSchema.parse(structuredClone(streetFixture)) as Analysis;
const plan = (over: Partial<StreetPlan> = {}): StreetPlan => ({
  length_m: 20, fill: 'trees', trees_m: [1, 9], pit_m: 1, obstacles: [], plant_name: null, basis: 'test',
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
    expect(HYBRID_OSM_OPACITY).toBeGreaterThan(0);
    expect(HYBRID_OSM_OPACITY).toBeLessThan(1);
  });
  it('says the satellite image is 10 m and blurry only when it is enlarged past its real detail', () => {
    expect(SATELLITE_NAME).toContain('10 m');
    expect(SATELLITE_HYBRID_NAME).toContain('10 m');
    expect(satelliteZoomNote('Harita', 18, 14)).toBeNull();
    expect(satelliteZoomNote(SATELLITE_NAME, 14, 14)).toBeNull();
    expect(satelliteZoomNote(SATELLITE_NAME, 17, 14)).toContain('bulanık');
    expect(satelliteZoomNote(SATELLITE_HYBRID_NAME, 16, undefined)).toContain('10 m');
  });

  it('does not apply the Sentinel-2 10 m limitation to MapTiler imagery', () => {
    expect(satelliteZoomNote('MapTiler Satellite (yüksek ayrıntı)', 22, 21)).toBeNull();
    expect(satelliteZoomNote('MapTiler Hybrid (uydu + etiketler)', 22, 21)).toBeNull();
  });
});
