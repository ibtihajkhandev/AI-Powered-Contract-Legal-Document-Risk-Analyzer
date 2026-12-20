import express, { type NextFunction, type Request, type Response } from 'express';
import { createApiRouter } from '../src/api-router.js';

const app = express();
const apiRouter = createApiRouter();

// Handle both full /api/* URLs and stripped paths if a proxy rewrites the prefix
app.use('/api', apiRouter);
app.use('/', apiRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Vercel API Error]', err.message);
  if (!res.headersSent) {
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

export default app;
