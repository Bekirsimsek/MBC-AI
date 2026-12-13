import { Router } from 'express';
import { EarthFactsRequestSchema, SatelliteRequestSchema } from '@urban2053/shared';
import { apiError } from '../errors.js';
import type { SatelliteService } from '../services/satellite.js';

export function createSatelliteRouter(service: SatelliteService) {
  const router = Router();
  /** Sentinel-2 view of the drawn lot and the model's land-cover reading, cross-checked against the user's inputs. */
  router.post('/', async (req, res) => {
    const input = SatelliteRequestSchema.safeParse(req.body);
    if (!input.success) { apiError(res, 400, 'INVALID_AREA', 'Çizilen alanı kontrol edin.', input.error.issues); return; }
    const result = await service.check(input.data).catch(() => undefined);
    if (result === null) { apiError(res, 400, 'AREA_TOO_LARGE', 'Uydu kontrolü en fazla 3 km genişliğindeki alanlar için yapılır.'); return; }
    if (!result) { apiError(res, 503, 'SATELLITE_UNAVAILABLE', 'Uydu görüntüsü şu an alınamadı.'); return; }
    res.json(result);
  });
  /** Measured vegetation and modelled soil for the lot, shown as soon as the result opens (no image, no AI). */
  router.post('/earth', async (req, res) => {
    const input = EarthFactsRequestSchema.safeParse(req.body);
    if (!input.success) { apiError(res, 400, 'INVALID_AREA', 'Çizilen alanı kontrol edin.', input.error.issues); return; }
    if (!service.earth) { apiError(res, 503, 'EARTH_UNAVAILABLE', 'Toprak ve bitki örtüsü bilgisi şu an alınamadı.'); return; }
    const result = await service.earth(input.data).catch(() => undefined);
    if (result === null) { apiError(res, 400, 'AREA_TOO_LARGE', 'Toprak ve bitki örtüsü bilgisi en fazla 3 km genişliğindeki alanlar için alınır.'); return; }
    if (!result) { apiError(res, 503, 'EARTH_UNAVAILABLE', 'Toprak ve bitki örtüsü bilgisi şu an alınamadı.'); return; }
    res.json(result);
  });
  return router;
}
