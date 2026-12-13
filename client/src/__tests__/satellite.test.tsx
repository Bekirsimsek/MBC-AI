import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import lotFixture from '../../../shared/fixtures/lot.analysis.json' with { type: 'json' };
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import { AnalysisSchema, type Analysis, type NdviSummary, type SatelliteResult } from '@urban2053/shared';
import { SatelliteCheck, satelliteRequest } from '../results/SatelliteCheck';
import { getSatelliteLayerConfig } from '../api';

const lot = () => AnalysisSchema.parse(structuredClone(lotFixture)) as Analysis;
const result = (over: Partial<SatelliteResult> = {}): SatelliteResult => ({
  status: 'ok', image: { data_url: 'data:image/jpeg;base64,AA==', bbox_3857: [0, 0, 100, 100], width_px: 512, height_px: 512 },
  outline_3857: [[[10, 10], [90, 10], [90, 90], [10, 10]]], attribution_tr: 'Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH',
  detail: 'low', detail_note_tr: 'Görüntü 10 m çözünürlüklü.', reading_source: 'ai', model: 'gemini-test', message_tr: null,
  reading: { land_cover: [{ kind: 'bare_soil', where_tr: 'Alanın ortası' }], agreement: [{ topic_tr: 'Kullanım', status: 'conflict', note_tr: 'Alanda yapı görünüyor.' }],
    summary_tr: 'Alan çoğunlukla toprak.', certainty: 'low', unknowns_tr: ['Tek ağaçlar'] },
  ...over,
});
const html = (r: SatelliteResult | null) => renderToString(<SatelliteCheck analysis={lot()} landUseTr="Ağaçlandırma" initial={r} />).replaceAll('<!-- -->', '');

describe('uydu kontrolü', () => {
  it('builds a request only for a drawn lot', () => {
    expect(satelliteRequest(lot(), 'Ağaçlandırma')).toMatchObject({ polygon: { type: 'Polygon' }, land_use_tr: 'Ağaçlandırma', photo_notes_tr: [] });
    expect(satelliteRequest(AnalysisSchema.parse(structuredClone(streetFixture)) as Analysis, null)).toBeNull();
  });
  it('waits for the user before asking for an image', () => {
    expect(html(null)).toContain('Uydu görüntüsüyle kontrol et');
  });
  it('shows vegetation and soil before the image is asked for', () => {
    const ndvi: NdviSummary = { status: 'ok', scene_id: 'S2', scene_date: '2026-09-12', cloud_pct: 1, mean: 0.1, median: 0.1, p2: 0, p98: 0.2, valid_pixels: 900,
      class: 'bare', class_tr: 'çıplak', note_tr: '', source_tr: 's', source_url: 'u' };
    const h = renderToString(<SatelliteCheck analysis={lot()} landUseTr="Ağaçlandırma" initialEarth={{ ndvi, soil: null }} />).replaceAll('<!-- -->', '');
    expect(h).toContain('Bitki örtüsü');
    expect(h).toContain('Uydu görüntüsüyle kontrol et');
  });
  it('shows the image, the attribution, the detail level and the AI findings labelled as from the satellite', () => {
    const h = html(result());
    expect(h).toContain('Görsel yorum, tahmin');
    expect(h).toContain('s2maps.eu by EOX');
    expect(h).toContain('Görüntü ayrıntısı: düşük');
    expect(h).toContain('Çıplak toprak:');
    expect(h).toContain('Kullanım: Çelişki');
    expect(h).toContain('güven: düşük');
  });
  it('labels a mock reading and explains a missing one', () => {
    expect(html(result({ reading_source: 'mock' }))).toContain('Deneme verisi');
    expect(html(result({ reading: null, reading_source: 'off', message_tr: 'Yapay zekâ anahtarı tanımlı olmadığı için görüntü yorumlanmadı.' }))).toContain('yorumlanmadı');
  });
  it('passes the native zoom of the open layer to the map', () => {
    expect(getSatelliteLayerConfig({ ok: true, satellite_configured: true, satellite_tile_url: 'https://t/{z}/{y}/{x}.jpg', satellite_attribution: 'EOX', satellite_max_native_zoom: 14 }))
      .toEqual({ tileUrl: 'https://t/{z}/{y}/{x}.jpg', attribution: 'EOX', maxNativeZoom: 14 });
  });
});
