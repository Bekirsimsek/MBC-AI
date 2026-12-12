import { Router } from 'express';
import type { Geocoder } from '../services/nominatim.js';
import { apiError } from '../errors.js';
export function createGeocodeRouter(geocode: Geocoder) {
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
  router.get('/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      apiError(res, 400, 'INVALID_POINT', 'Geçerli bir enlem ve boylam gönderin.'); return;
    }
    if (req.query.detail === 'street') {
      const info = typeof geocode.streetInfo === 'function' ? await geocode.streetInfo(lat, lon).catch(() => null) : null;
      if (!info || (!info.label && !info.street_use)) { apiError(res, 503, 'REVERSE_GEOCODE_UNAVAILABLE', 'Yer adı bulunamadı.'); return; }
      res.json(info);
      return;
    }
    const label = typeof geocode.reverse === 'function' ? await geocode.reverse(lat, lon, 'place').catch(() => null) : null;
    if (!label) { apiError(res, 503, 'REVERSE_GEOCODE_UNAVAILABLE', 'Yer adı bulunamadı.'); return; }
    res.json({ label });
  });
  return router;
}
