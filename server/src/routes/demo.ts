import { Router } from 'express';
import { demoDirectory, listDemos, loadDemo, validDemoName } from '../services/demo.js';
import { apiError } from '../errors.js';
export function createDemoRouter(directory = demoDirectory) {
  const router = Router();
  router.get('/', async (_req, res) => { res.json(await listDemos(directory)); });
  router.get('/:name', async (req, res) => {
    const name = req.params.name;
    if (!validDemoName(name)) { apiError(res, 400, 'INVALID_DEMO_NAME', 'Demo adı geçersiz.'); return; }
    const demo = await loadDemo(name, directory);
    if (!demo) { apiError(res, 404, 'DEMO_NOT_FOUND', 'Geçerli kayıtlı demo bulunamadı.'); return; }
    res.json(demo);
  });
  return router;
}
