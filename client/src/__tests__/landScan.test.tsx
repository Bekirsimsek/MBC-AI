import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CLIMATE_SOURCE, emptyScanFeatures, scanLand, type LandScan, type Position } from '@urban2053/shared';

vi.mock('../map/MapView', () => ({ MapView: () => <div>Harita</div> }));
vi.mock('../map/DrawingMap', () => ({ DrawingMap: () => <div>Çizim haritası</div> }));
vi.mock('../landScan/ScanMap', () => ({ ScanMap: () => <div>Tarama haritası</div> }));

import { App } from '../App';
import { LandScanView, ScanResult } from '../landScan/LandScanView';
import { bboxFromBounds, cellFacts, firstInterestingCell, scanHeadline, selectionStatus } from '../landScan/scanView';

const LAT = 39.9, LON = 32.8;
const M_LAT = 1 / 111_195, M_LON = 1 / (111_195 * Math.cos((LAT * Math.PI) / 180));
const P = (x: number, y: number): Position => [LON + x * M_LON, LAT + y * M_LAT];
const rect = (x: number, y: number, w: number, h: number): Position[] => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)];
const bbox = { south: LAT, west: LON, north: LAT + 1000 * M_LAT, east: LON + 1000 * M_LON };

function sampleScan(): LandScan {
  const features = emptyScanFeatures();
  features.water_lines.push([P(0, -100), P(0, 1100)]);
  features.built_areas.push(rect(700, 700, 300, 300));
  const result = scanLand({ bbox, features, elevations: Array.from({ length: 100 }, () => 900), climate: {
    source: CLIMATE_SOURCE, period: { start: '2016-01-01', end: '2025-12-31' }, annual_precip_mm: 400, summer_precip_mm: 40,
    hottest_month_mean_max_c: 30, coldest_month_mean_min_c: -3, abs_min_c: -14, hot_days_over_30_per_year: 40, aridity_index: 0.4,
    grid_note: '~25 km ızgara, kentsel mikroklima yansımaz',
  } });
  if (!result.ok) throw new Error('scan failed');
  return result.value;
}

describe('third section on the first screen', () => {
  it('offers land scanning next to the two existing sections', () => {
    const html = renderToString(<App />);
    expect(html).toContain('Boş arazi yeşillendirme');
    expect(html).toContain('Sokak / cadde peyzaj tasarımı');
    expect(html).toContain('Uygun arazi taraması');
    // The wizard stays the default section.
    expect(html).toContain('Yer neresi?');
  });

  it('explains the scan and says it is a preliminary screening', () => {
    const html = renderToString(<LandScanView />);
    expect(html).toContain('Hangi bölgeyi tarayalım?');
    expect(html).toContain('ön taramadır, kesin tespit değildir');
    expect(html).toContain('toprak verisi olmadan sınıflanır');
    expect(html).toContain('Bölgeyi tara');
    expect(html).toContain('Henüz bölge seçilmedi');
  });
});

describe('scan view helpers', () => {
  it('turns map bounds into a box and checks its size in plain Turkish', () => {
    const b = bboxFromBounds({ getSouth: () => bbox.south, getWest: () => bbox.west, getNorth: () => bbox.north, getEast: () => bbox.east });
    expect(b).toEqual(bbox);
    expect(selectionStatus(b)).toMatchObject({ ok: true, text: expect.stringContaining('1 km²') });
    expect(selectionStatus({ south: 39, west: 32, north: 39.1, east: 32.1 }).ok).toBe(false);
    expect(selectionStatus(null).ok).toBe(false);
  });

  it('writes unknown values as unknown, never 0', () => {
    const cell = { ...sampleScan().cells[0]!, elevation_m: null, slope_pct: null, water_distance_m: null };
    expect(cellFacts(cell)).toEqual(['Yükseklik: bilinmiyor', 'Eğim: bilinmiyor', 'Su kaynağı: yakında işaretli yok']);
  });

  it('summarises the region and opens an agriculture cell first', () => {
    const scan = sampleScan();
    expect(scanHeadline(scan)).toContain('100 parçaya bölündü');
    expect(firstInterestingCell(scan)!.class).toBe('agriculture');
    const none = { ...scan, counts: { agriculture: 0, trees: 0, unsuitable: 100 } };
    expect(scanHeadline(none)).toContain('bulunamadı');
    const noMap = { ...scan, data_status: { ...scan.data_status, map: false } };
    expect(scanHeadline(noMap)).toMatch(/^Harita verisi alınamadı; sonuç yalnız eğim ve iklime göre\./);
  });
});

describe('scan result panel', () => {
  it('shows the legend with text labels, the cell reasons, region notes and sources', () => {
    const scan = sampleScan();
    const first = firstInterestingCell(scan)!;
    const html = renderToString(<ScanResult scan={scan} warnings={['Yükseklik verisi alınamadı.']} selected={{ row: first.row, col: first.col }} onCellSelect={() => {}} />);
    expect(html).toContain('Ön tarama, kesin tespit değil');
    expect(html).toContain('Tarıma uygun');
    expect(html).toContain('Ağaçlandırmaya uygun');
    expect(html).toContain('Uygun değil');
    expect(html).toContain('Neden?');
    expect(html).toContain('Sulama suyuna yakın');
    expect(html).toContain('Bölgenin iklimi');
    expect(html).toContain('Prototip parametresi');
    expect(html).toContain('Yükseklik verisi alınamadı.');
    expect(html).toContain('OpenStreetMap');
  });

  it('offers print and hands the chosen cell over to the lot flow only when asked', () => {
    const scan = sampleScan();
    const first = firstInterestingCell(scan)!;
    const sel = { row: first.row, col: first.col };
    const without = renderToString(<ScanResult scan={scan} warnings={[]} selected={sel} onCellSelect={() => {}} />);
    expect(without).toContain('Yazdır / PDF kaydet');
    expect(without).not.toContain('Bu parçayı boş arazi olarak incele');
    const withInspect = renderToString(<ScanResult scan={scan} warnings={[]} selected={sel} onCellSelect={() => {}} onInspectCell={() => {}} />);
    expect(withInspect).toContain('Bu parçayı boş arazi olarak incele');
  });
});

describe('ekrandaki alanı seçme', () => {
  it('cuts a wide view to a centred square the scan accepts and keeps a small one as it is', async () => {
    const { clipToScanSize, selectionStatus } = await import('../landScan/scanView');
    const wide = { south: 39.55, west: 32.1, north: 39.61, east: 32.18 };
    expect(selectionStatus(wide).ok).toBe(false);
    const clipped = clipToScanSize(wide)!;
    expect(selectionStatus(clipped).ok).toBe(true);
    expect((clipped.south + clipped.north) / 2).toBeCloseTo(39.58, 6);
    expect((clipped.west + clipped.east) / 2).toBeCloseTo(32.14, 6);
    const small = { south: 39.58, west: 32.14, north: 39.585, east: 32.145 };
    expect(clipToScanSize(small)).toEqual(small);
    expect(clipToScanSize(null)).toBeNull();
  });
});
