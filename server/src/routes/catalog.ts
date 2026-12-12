import { Router } from 'express';
import { loadCatalog } from '../services/catalog.js';
import { apiError } from '../errors.js';
export function createCatalogRouter(catalog: typeof loadCatalog = loadCatalog) {
  const router = Router();
  for (const kind of ['plants', 'interventions'] as const) {
    router.get('/' + kind, async (_req, res) => {
      const result = await catalog();
      if (!result.ok) { apiError(res, 503, 'CATALOG_UNAVAILABLE', 'Kaynaklı katalog henüz hazır değil.', result.errors); return; }
      res.json(result.value[kind]);
    });
  }
  return router;
}
