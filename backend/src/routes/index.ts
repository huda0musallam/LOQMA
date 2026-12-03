import { Router } from 'express';
import { authRouter } from '../features/auth/auth.routes.js';
import { healthRouter } from '../features/health/health.routes.js';
import { impactRouter } from '../features/impact/impact.routes.js';
import { adminDonationsRouter, donationsRouter } from '../features/listings/listings.routes.js';
import {
  adminOrganizationsRouter,
  organizationsRouter,
} from '../features/organizations/organizations.routes.js';
import { adminReportsRouter, reportsRouter } from '../features/reports/reports.routes.js';
import {
  adminReservationsRouter,
  reservationsRouter,
} from '../features/reservations/reservations.routes.js';

/** Mounts every feature router under /api. Add one line per new feature. */
export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/organizations', organizationsRouter);
apiRouter.use('/admin/organizations', adminOrganizationsRouter);
apiRouter.use('/donations', donationsRouter);
apiRouter.use('/reservations', reservationsRouter);
apiRouter.use('/impact', impactRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/admin/reports', adminReportsRouter);
apiRouter.use('/admin/donations', adminDonationsRouter);
apiRouter.use('/admin/reservations', adminReservationsRouter);
