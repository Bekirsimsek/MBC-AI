import { Router } from 'express';
import type { CityPlan } from '@urban2053/shared';
import { apiError } from '../errors.js';
import { validCityId, type CitySource } from '../services/cityData.js';
import type { CityPlanWriter } from '../services/ai/cityPlan.js';

/** City report: profile from cached open data, and a 2053 plan written by the model (or rules) from that profile. */
export function createCitiesRouter(cities: CitySource, writer: CityPlanWriter) {
  const router = Router();
  // One plan per city and data version while the server runs, so repeated clicks do not spend the free AI quota.
  const plans = new Map<string, Promise<CityPlan>>();
  router.get('/', async (_req, res) => { res.json(await cities.list()); });
  router.get('/:id', async (req, res) => {
    const id = req.params.id;
    const profile = validCityId(id) ? await cities.profile(id) : null;
    if (!profile) { apiError(res, 404, 'CITY_NOT_FOUND', 'Bu şehir için kayıtlı veri bulunamadı.'); return; }
    res.json(profile);
  });
  router.post('/:id/plan', async (req, res) => {
    const id = req.params.id;
    const profile = validCityId(id) ? await cities.profile(id) : null;
    if (!profile) { apiError(res, 404, 'CITY_NOT_FOUND', 'Bu şehir için kayıtlı veri bulunamadı.'); return; }
    const key = JSON.stringify(profile); // A climate recovery may change indicators within the same day.
    let plan = plans.get(key);
    if (!plan) {
      plan = writer.write(profile);
      plans.set(key, plan);
      // A rules answer (model off or failed) is not kept, so a later click can try the model again.
      void plan.then((p) => { if (p.source === 'rules') plans.delete(key); }, () => plans.delete(key));
    }
    try { res.json(await plan); }
    catch { apiError(res, 502, 'CITY_PLAN_FAILED', 'Plan hazırlanamadı.'); }
  });
  return router;
}
