import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import type { Env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { requestLogger } from './middleware/requestLogger.js';
import { apiRouter } from './routes/index.js';

// Built-in Zod messages in Arabic: the frontend shows validation messages to users as-is.
z.config(z.locales.ar());

/** Builds the Express app without listening, so tests can drive it with Supertest. */
export function createApp(config: Pick<Env, 'CORS_ORIGINS'>) {
  const app = express();

  app.use(requestLogger);
  app.use(helmet());
  // Explicit origin allow-list; credentials allowed so a future cookie session can work.
  app.use(cors({ origin: config.CORS_ORIGINS, credentials: true }));
  // CSRF defence for state-changing requests (see middleware/originCheck.ts).
  app.use(originCheck(config.CORS_ORIGINS));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
