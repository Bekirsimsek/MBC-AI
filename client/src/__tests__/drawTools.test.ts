import { describe, expect, it } from 'vitest';
import { geometryForMode, lineStringFromLatLngs, polygonFromLatLngs, previewMeasurements } from '../map/drawTools';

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
