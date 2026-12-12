import express from 'express';
import { CONTRACT_VERSION } from '@urban2053/shared';

// C1 skeleton only. Routes, services and validation are added by P2 (C5, C6, C10).
export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, contract_version: CONTRACT_VERSION });
  });

  return app;
}
