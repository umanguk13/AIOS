import { Router } from 'express';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'api' });
});

healthRouter.get('/live', (_req, res) => {
  res.json({ status: 'live', service: 'api' });
});

healthRouter.get('/ready', async (_req, res) => {
  res.json({ status: 'ready', service: 'api', database: 'pending', redis: 'pending' });
});
