import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLayerId, geometryForMode, lineStringFromLatLngs, polygonFromLatLngs, previewMeasurements, validObstacles } from '../map/drawTools';
import { formatMeasurement, MEASUREMENT_LABEL_TR } from '../measurementFormat';

describe('draw tools', () => {
  it('converts Leaflet latitude/longitude order to GeoJSON longitude/latitude order', () => {
    expect(lineStringFromLatLngs([{ lat: 41, lng: 29 }, { lat: 41.001, lng: 29.001 }])).toEqual({
      type: 'LineString',
      coordinates: [[29, 41], [29.001, 41.001]],
    });
  });

  it('requires two corridor cross-sections', () => {
    const result = geometryForMode('corridor', [{
      id: 'site',
      role: 'corridor-site',
      geometry: lineStringFromLatLngs([{ lat: 41, lng: 29 }, { lat: 41.001, lng: 29.001 }]),
    }], []);
    expect(result.geometry).toBeNull();
    expect(result.error).toContain('en az 2 enkesit');
  });

  it('returns a Turkish error for a self-intersecting polygon', () => {
    const polygon = polygonFromLatLngs([[{ lat: 41, lng: 29 }, { lat: 41.001, lng: 29.001 }, { lat: 41, lng: 29.001 }, { lat: 41.001, lng: 29 }, { lat: 41, lng: 29 }]]);
    const result = geometryForMode('polygon', [{ id: 'site', role: 'polygon-site', geometry: polygon }], []);
    expect(result.geometry).toBeNull();
    expect(result.error).toContain('kendini kesiyor');
  });

  it('uses shared measurements for a valid polygon preview', () => {
    const polygon = polygonFromLatLngs([[{ lat: 41, lng: 29 }, { lat: 41, lng: 29.001 }, { lat: 41.001, lng: 29.001 }, { lat: 41.001, lng: 29 }, { lat: 41, lng: 29 }]]);
    const result = geometryForMode('polygon', [{ id: 'site', role: 'polygon-site', geometry: polygon }], []);
    const preview = previewMeasurements('polygon', result.geometry);
    expect(preview?.ok).toBe(true);
    if (preview?.ok) expect(preview.value.measurements.map((item) => item.key)).toEqual(['site_area', 'protected_area', 'candidate_area']);
  });
});

describe('draw step helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps only complete obstacle rows', () => {
    expect(validObstacles([
      { start_m: 5, end_m: 8, reason: ' ağaç ' },
      { start_m: Number.NaN, end_m: Number.NaN, reason: '' },
      { start_m: 3, end_m: 2, reason: 'ters' },
      { start_m: 1, end_m: 2, reason: '' },
    ])).toEqual([{ start_m: 5, end_m: 8, reason: 'ağaç' }]);
  });

  it('creates unique layer ids without crypto.randomUUID (http demo)', () => {
    vi.stubGlobal('crypto', {});
    const a = createLayerId();
    const b = createLayerId();
    expect(a).not.toBe(b);
  });

  it('shows Turkish labels, Turkish number format and "bilinmiyor" for null', () => {
    expect(MEASUREMENT_LABEL_TR.candidate_strip_width).toBe('Aday şerit genişliği');
    const base = { method: 'map' as const, source: 'test', uncertainty: null, conflict_with: [] };
    expect(formatMeasurement({ ...base, key: 'site_area', value: 20263.184, unit: 'm2' })).toBe('20.263,18 m²');
    expect(formatMeasurement({ ...base, key: 'candidate_strip_width', value: null, unit: 'm' })).toBe('bilinmiyor');
  });
});
