import { Router } from 'express';
import { LineStringSchema, estimateRoadWidth, lineLengthM, streetFactsFromMap } from '@urban2053/shared';
import { z } from 'zod';
import type { BuildingSource } from '../services/overpass.js';
import { apiError } from '../errors.js';

const MAX_STREET_M = 1500;
const RequestSchema = z.strictObject({ street: LineStringSchema.extend({ coordinates: LineStringSchema.shape.coordinates.max(100) }) });

export function createMapRouter(buildings: BuildingSource) {
  const router = Router();
  /**
   * Building-to-building road width from OpenStreetMap footprints along the drawn street line, plus the street's own
   * tags (carriageway width, sidewalk). `road` is null when no buildings were found on both sides.
   */
  router.post('/road-width', async (req, res) => {
    const input = RequestSchema.safeParse(req.body);
    if (!input.success) { apiError(res, 400, 'INVALID_STREET', 'Sokak çizgisini kontrol edin.', input.error.issues); return; }
    const length = lineLengthM(input.data.street);
    if (!(length > 0) || length > MAX_STREET_M) { apiError(res, 400, 'INVALID_STREET', 'Sokak çizgisi 0 ile 1500 m arasında olmalı.'); return; }
    const data = await buildings(input.data.street).catch(() => null);
    if (!data) { apiError(res, 503, 'MAP_DATA_UNAVAILABLE', 'Harita verisi şu an alınamadı; yol genişliğini elle yazabilirsiniz.'); return; }
    const road = estimateRoadWidth(input.data.street, data.buildings);
    const street = streetFactsFromMap(input.data.street, data.highways, road?.width_m ?? null);
    res.json({ road, street });
  });
  return router;
}
