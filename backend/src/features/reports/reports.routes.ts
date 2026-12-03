import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import { idParamSchema } from '../../lib/schemas.js';
import { noStore } from '../../middleware/noStore.js';
import { validate } from '../../middleware/validate.js';
import {
  authenticate,
  currentUser,
  requireApprovedOrganization,
  requireRole,
} from '../auth/auth.middleware.js';
import {
  adminReportsQuerySchema,
  createReportSchema,
  myReportsQuerySchema,
  reportDecisionSchema,
} from './reports.schemas.js';
import * as reportsService from './reports.service.js';

/**
 * Reports by organization members, mounted at /api/reports. Admins use /api/admin/reports.
 * DONOR is a donor whose profile is not completed: it is let in so that it gets
 * PROFILE_INCOMPLETE rather than FORBIDDEN when it tries to report.
 */
export const reportsRouter = Router();

reportsRouter.use(noStore, authenticate, requireRole('CHARITY', 'DONOR', 'RESTAURANT', 'BAKERY'));

reportsRouter.post(
  '/',
  requireApprovedOrganization,
  validate({ body: createReportSchema }),
  async (req, res) => {
    sendData(res, await reportsService.create(currentUser(res), req.body), 201);
  },
);

// Declared before '/:id' so that "my" is not read as an id. Reading has no approval check: an
// organization that was suspended later can still follow the reports it wrote.
reportsRouter.get('/my', validate({ query: myReportsQuerySchema }), async (req, res) => {
  sendData(res, await reportsService.listMine(currentUser(res), req.query));
});

reportsRouter.get('/:id', validate({ params: idParamSchema }), async (req, res) => {
  sendData(res, await reportsService.getMine(currentUser(res), req.params.id));
});

/** Report review, mounted at /api/admin/reports. Admin only. */
export const adminReportsRouter = Router();

// Authentication and the role check run before validation, so other callers learn nothing
// about these routes beyond 401/403.
adminReportsRouter.use(noStore, authenticate, requireRole('ADMIN'));

adminReportsRouter.get('/', validate({ query: adminReportsQuerySchema }), async (req, res) => {
  sendData(res, await reportsService.listForAdmin(req.query));
});

adminReportsRouter.get('/:id', validate({ params: idParamSchema }), async (req, res) => {
  sendData(res, await reportsService.getForAdmin(req.params.id));
});

adminReportsRouter.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: reportDecisionSchema }),
  async (req, res) => {
    sendData(res, await reportsService.decide(currentUser(res).id, req.params.id, req.body));
  },
);
