import { Router } from 'express';
import { authRouter } from '../features/auth/auth.routes.js';
import { healthRouter } from '../features/health/health.routes.js';
import { donationsRouter } from '../features/listings/listings.routes.js';
import { adminOrganizationsRouter } from '../features/organizations/organizations.routes.js';

/** Mounts every feature router under /api. Add one line per new feature. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/admin/organizations', adminOrganizationsRouter);
apiRouter.use('/donations', donationsRouter);
