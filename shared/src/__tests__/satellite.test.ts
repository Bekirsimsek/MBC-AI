import { describe, expect, it } from 'vitest';
import {
  AiSatelliteReadingSchema, SATELLITE_LAYER, readingHasNoDigits, satelliteDetail, satelliteFrame, satelliteImageUrl, toMercator,
  type Polygon,
} from '../index.js';

// A square of about 40 × 40 m in Istanbul (1 600 m²).
const d = 40 / 111320;
const lat = 41;
const dLon = d / Math.cos((lat * Math.PI) / 180);
const square = (scale = 1): Polygon => ({ type: 'Polygon', coordinates: [[[29, lat], [29 + dLon * scale, lat], [29 + dLon * scale, lat + d * scale], [29, lat + d * scale], [29, lat]]] });

describe('satellite frame', () => {
  it('keeps a small lot in the centre of a square window at least 300 m wide', () => {
    const f = satelliteFrame(square())!;
    const [x0, y0, x1, y1] = f.bbox;
    expect(x1 - x0).toBeCloseTo(y1 - y0, 6);
    expect((x1 - x0) * Math.cos((lat * Math.PI) / 180)).toBeCloseTo(300, 0);
    const [cx, cy] = toMercator([29 + dLon / 2, lat + d / 2]);
    expect((x0 + x1) / 2).toBeCloseTo(cx, 0);
    expect((y0 + y1) / 2).toBeCloseTo(cy, 0);
    expect(f.side_m).toBeCloseTo(40, 0);
  });
  it('refuses a lot wider than 3 km', () => {
    expect(satelliteFrame(square(80))).toBeNull();
  });
  it('builds one WMS GetMap request for the EOX Sentinel-2 cloudless layer', () => {
    const url = satelliteImageUrl(satelliteFrame(square())!);
    expect(url).toMatch(/^https:\/\/tiles\.maps\.eox\.at\/wms\?SERVICE=WMS&/);
    expect(url).toContain(`LAYERS=${SATELLITE_LAYER}`);
    expect(url).toContain('SRS=EPSG%3A3857');
    expect(url).toContain('WIDTH=512&HEIGHT=512');
  });
});

describe('satellite detail', () => {
  it('is low for a lot of a few pixels and medium for a large one', () => {
    expect(satelliteDetail(square())).toMatchObject({ detail: 'low' });
    expect(satelliteDetail(square()).note_tr).toContain('yaklaşık 16 piksel');
    expect(satelliteDetail(square(5)).detail).toBe('medium');
  });
});

describe('satellite reading', () => {
  const reading = {
    land_cover: [{ kind: 'bare_soil', where_tr: 'Alanın ortası' }],
    agreement: [{ topic_tr: 'Kullanım', status: 'consistent', note_tr: 'Boş toprak ağaçlandırmaya uygun görünüyor.' }],
    summary_tr: 'Alan çoğunlukla çıplak toprak.', certainty: 'low', unknowns_tr: [],
  };
  it('accepts a reading without numbers and flags one with a digit', () => {
    const r = AiSatelliteReadingSchema.parse(reading);
    expect(readingHasNoDigits(r)).toBe(true);
    expect(readingHasNoDigits({ ...r, summary_tr: 'Alanın 3 tarafı yol.' })).toBe(false);
  });
  it('rejects unknown land cover kinds and extra fields', () => {
    expect(AiSatelliteReadingSchema.safeParse({ ...reading, land_cover: [{ kind: 'forest', where_tr: 'x' }] }).success).toBe(false);
    expect(AiSatelliteReadingSchema.safeParse({ ...reading, area_m2: 5 }).success).toBe(false);
  });
});
