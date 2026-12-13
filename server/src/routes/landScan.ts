import { Router } from 'express';
import { LandScanRequestSchema, buildScanGrid, checkScanArea, scanLand, type ClimateSummary, type Location, type Polygon } from '@urban2053/shared';
import { noMappedFeatures, type ElevationSource, type ScanMapSource } from '../services/landScan.js';
import { offNdviSource, offSoilSource, type NdviSource, type SoilSource } from '../services/earthData.js';
import { apiError } from '../errors.js';

export interface LandScanSources {
  map: ScanMapSource;
  elevation: ElevationSource;
  climate: (location: Location) => Promise<ClimateSummary | null>;
  /** Optional extras shown beside the scan; they never change the cell classes. */
  ndvi?: NdviSource;
  soil?: SoilSource;
}

export function createLandScanRouter(sources: LandScanSources) {
  const router = Router();
  /**
   * A completed query may contain no mapped features. Transport failures use the shared
   * slope/climate fallback when elevation is available.
   */
  router.post('/', async (req, res) => {
    const input = LandScanRequestSchema.safeParse(req.body);
    if (!input.success) { apiError(res, 400, 'INVALID_BBOX', 'Taranacak bölgeyi kontrol edin.', input.error.issues); return; }
    const bbox = input.data.bbox;
    const area = checkScanArea(bbox);
    if (!area.ok) { apiError(res, 400, 'SCAN_AREA', area.message_tr); return; }
    const centers = buildScanGrid(bbox).cells.map((c) => c.center);
    const center: Location = { lat: (bbox.south + bbox.north) / 2, lon: (bbox.west + bbox.east) / 2, label: null };
    const region: Polygon = { type: 'Polygon', coordinates: [[[bbox.west, bbox.south], [bbox.east, bbox.south], [bbox.east, bbox.north], [bbox.west, bbox.north], [bbox.west, bbox.south]]] };
    const [features, elevations, climate, ndvi, soil] = await Promise.all([
      sources.map(bbox).catch(() => null),
      sources.elevation(centers).catch(() => null),
      sources.climate(center).catch(() => null),
      (sources.ndvi ?? offNdviSource)(region).catch(() => null),
      (sources.soil ?? offSoilSource)(center).catch(() => null),
    ]);
    const result = scanLand({ bbox, features, elevations, climate });
    if (!result.ok) {
      const unavailable = result.errors[0]?.code === 'MAP_DATA_UNAVAILABLE';
      apiError(res, unavailable ? 503 : 400, result.errors[0]?.code ?? 'SCAN_FAILED', result.errors[0]?.message_tr ?? 'Tarama yapılamadı.');
      return;
    }
    // map=true records a completed query. Zero mapped coverage cannot establish vacancy.
    if (features && noMappedFeatures(features)) {
      const note = 'OpenStreetMap sorgusunda ilgili kayıt bulunamadı. Bu, arazinin boş olduğunu göstermez. Kullanımı ve su kaynaklarını sahada doğrulayın.';
      result.warnings.unshift(note);
      result.value.notes_tr.unshift(note);
      for (const cell of result.value.cells) cell.reasons_tr.unshift(note);
    }
    res.json({ scan: result.value, warnings: result.warnings, ndvi, soil });
  });
  return router;
}
