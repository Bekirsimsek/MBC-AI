import { Router } from 'express';
import type { createGeocoder } from '../services/nominatim.js';
import { apiError } from '../errors.js';
export function createGeocodeRouter(geocode: ReturnType<typeof createGeocoder>) {
  const router = Router();
  router.get('/', async (req, res) => {
    const q = req.query.q;
    if (typeof q !== 'string' || q.trim().length < 2 || q.length > 200) {
      apiError(res, 400, 'INVALID_QUERY', 'Konum araması için 2–200 karakter girin.'); return;
    }
    const results = await geocode(q.trim()).catch(() => null);
    if (!results) { apiError(res, 503, 'GEOCODE_UNAVAILABLE', 'Konum araması yapılamadı. Haritadan konum seçebilirsiniz.'); return; }
    res.json(results);
  });
  return router;
}
