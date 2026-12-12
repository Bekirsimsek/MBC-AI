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

  it('accepts a street drawn as one line: sidewalk sections are optional, the width stays unknown', () => {
    const result = geometryForMode('corridor', [{
      id: 'site',
      role: 'corridor-site',
      geometry: lineStringFromLatLngs([{ lat: 41, lng: 29 }, { lat: 41.001, lng: 29.001 }]),
    }], []);
    expect(result.error).toBeNull();
    expect(result.geometry?.sections).toEqual([]);
    const preview = previewMeasurements('corridor', result.geometry);
    if (preview?.ok) expect(preview.value.measurements.find((m) => m.key === 'sidewalk_width_min')?.value).toBeNull();
    expect(geometryForMode('corridor', [], []).error).toContain('merkez çizgisini');
  });

  it('a tape-measured narrowest width makes corridor cross-sections optional', () => {
    const site = { id: 'site', role: 'corridor-site' as const, geometry: lineStringFromLatLngs([{ lat: 41, lng: 29 }, { lat: 41, lng: 29.0003 }]) };
    const result = geometryForMode('corridor', [site], [], true);
    expect(result.error).toBeNull();
    expect(result.geometry?.sections).toEqual([]);
    const preview = previewMeasurements('corridor', result.geometry, undefined, [{ key: 'sidewalk_width_min', value: 2.6, unit: 'm', note: null }]);
    expect(preview?.ok).toBe(true);
    if (preview?.ok) expect(preview.value.measurements.find((m) => m.key === 'candidate_strip_width')?.value).toBe(0.6);
  });

  it('refuses two centre lines instead of silently using the older one', () => {
    const a = { id: 'a', role: 'corridor-site' as const, geometry: lineStringFromLatLngs([{ lat: 41, lng: 29 }, { lat: 41, lng: 29.001 }]) };
    const b = { ...a, id: 'b' };
    const result = geometryForMode('corridor', [a, b], [], true);
    expect(result.geometry).toBeNull();
    expect(result.error).toContain('Birden fazla merkez çizgisi');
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
    expect(MEASUREMENT_LABEL_TR.candidate_strip_width).toBe('Yeşile ayrılabilecek şerit genişliği');
    const base = { method: 'map' as const, source: 'test', uncertainty: null, conflict_with: [] };
    expect(formatMeasurement({ ...base, key: 'site_area', value: 20263.184, unit: 'm2' })).toBe('20.263,18 m²');
    expect(formatMeasurement({ ...base, key: 'candidate_strip_width', value: null, unit: 'm' })).toBe('bilinmiyor');
  });
});

describe('restoring field values', () => {
  it('puts tape-measured widths saved on the server back into the drawing step', async () => {
    const { fieldFromSaved } = await import('../map/drawTools');
    const saved = [
      { key: 'sidewalk_width_min' as const, value: 2.6, unit: 'm' as const, method: 'field' as const, source: 's', uncertainty: null, conflict_with: [] },
      { key: 'sidewalk_width_max' as const, value: 3.1, unit: 'm' as const, method: 'map' as const, source: 's', uncertainty: null, conflict_with: [] },
    ];
    expect(fieldFromSaved(saved)).toEqual([{ key: 'sidewalk_width_min', value: 2.6, unit: 'm', note: 'Kullanıcı saha ölçümü' }]);
  });
});
