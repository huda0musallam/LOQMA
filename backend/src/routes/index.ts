import { Router } from 'express';
import { authRouter } from '../features/auth/auth.routes.js';
import { healthRouter } from '../features/health/health.routes.js';

/** Mounts every feature router under /api. Add one line per new feature. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
