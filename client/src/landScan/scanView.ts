import { checkScanArea, type LandScan, type LandScanCell, type ScanBBox, type ScanClass } from '@urban2053/shared';

export const SCAN_TITLE_TR = 'Uygun arazi taraması';

export const CLASS_LABEL_TR: Record<ScanClass, string> = {
  agriculture: 'Tarıma uygun',
  trees: 'Ağaçlandırmaya uygun',
  unsuitable: 'Uygun değil',
};

/** Map colours; agriculture and trees are told apart by hue and lightness, unsuitable is a neutral grey. */
export const CLASS_COLOR: Record<ScanClass, string> = {
  agriculture: '#e0a526',
  trees: '#1f8048',
  unsuitable: '#9aa39d',
};

export const SCAN_ORDER: ScanClass[] = ['agriculture', 'trees', 'unsuitable'];

const fmt = (v: number, digits = 1): string => String(Math.round(v * 10 ** digits) / 10 ** digits).replace('.', ',');

/** Leaflet-like bounds to the scan's box; null when the box is empty. */
export function bboxFromBounds(b: { getSouth(): number; getWest(): number; getNorth(): number; getEast(): number }): ScanBBox | null {
  const box = { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() };
  return box.north > box.south && box.east > box.west ? box : null;
}

/** The visible map shrunk to a centred square of at most `sideM` (default just under 2 km), so it can be scanned. */
export function clipToScanSize(box: ScanBBox | null, sideM = 1990): ScanBBox | null {
  if (!box) return null;
  const lat = (box.south + box.north) / 2, lon = (box.west + box.east) / 2;
  const halfLat = sideM / 2 / 111320;
  const halfLon = sideM / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
  return { south: Math.max(box.south, lat - halfLat), north: Math.min(box.north, lat + halfLat),
    west: Math.max(box.west, lon - halfLon), east: Math.min(box.east, lon + halfLon) };
}

/** Can this box be scanned? Plain Turkish text either way. */
export function selectionStatus(bbox: ScanBBox | null): { ok: boolean; text: string } {
  if (!bbox) return { ok: false, text: 'Henüz bölge seçilmedi. "Dikdörtgen çiz" ile haritada taranacak yeri işaretleyin.' };
  const area = checkScanArea(bbox);
  if (!area.ok) return { ok: false, text: area.message_tr };
  return { ok: true, text: `Seçilen bölge yaklaşık ${fmt(area.area_km2, 2)} km². "Bölgeyi tara" ile başlatın.` };
}

/** One-sentence headline for the whole region. */
export function scanHeadline(scan: LandScan): string {
  return (scan.data_status.map ? '' : 'Harita verisi alınamadı; sonuç yalnız eğim ve iklime göre. ') + headlineText(scan);
}

function headlineText(scan: LandScan): string {
  const total = scan.cells.length;
  const { agriculture, trees } = scan.counts;
  if (agriculture === 0 && trees === 0) return `Bu bölgede tarım veya ağaçlandırma için uygun görünen yer bulunamadı (${total} parçanın hiçbiri).`;
  const parts = [agriculture > 0 ? `${agriculture} parça tarıma` : null, trees > 0 ? `${trees} parça ağaçlandırmaya` : null].filter(Boolean);
  return `Bölge ${total} parçaya bölündü: ${parts.join(', ')} uygun görünüyor.`;
}

/** Short facts for a cell, in plain Turkish; unknown values are said to be unknown. */
export function cellFacts(cell: LandScanCell): string[] {
  return [
    cell.elevation_m === null ? 'Yükseklik: bilinmiyor' : `Yükseklik: ${cell.elevation_m} m`,
    cell.slope_pct === null ? 'Eğim: bilinmiyor' : `Eğim: yaklaşık %${fmt(cell.slope_pct, 0)}`,
    cell.water_distance_m === null ? 'Su kaynağı: yakında işaretli yok' : cell.water_distance_m === 0 ? 'Su kaynağı: hücrenin içinde' : `Su kaynağı: ~${cell.water_distance_m >= 1000 ? `${fmt(cell.water_distance_m / 1000)} km` : `${Math.round(cell.water_distance_m / 10) * 10} m`}`,
  ];
}

/** Which cell to open first: the best one (agriculture, then trees), else the first. */
export function firstInterestingCell(scan: LandScan): LandScanCell | null {
  return scan.cells.find((c) => c.class === 'agriculture') ?? scan.cells.find((c) => c.class === 'trees') ?? scan.cells[0] ?? null;
}

export const DATA_STATUS_TR = (scan: LandScan): string[] => [
  scan.data_status.map ? 'Arazi kullanımı ve su kaynakları: OpenStreetMap' : 'Arazi kullanımı ve su kaynakları: harita verisi alınamadı',
  scan.data_status.elevation ? 'Eğim: Copernicus DEM 90 m (Open-Meteo)' : 'Eğim: yükseklik verisi alınamadı',
  scan.data_status.climate ? 'İklim: Open-Meteo (ERA5), son 10 yıl' : 'İklim: veri alınamadı',
];
