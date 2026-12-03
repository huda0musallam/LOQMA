import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import { idParamSchema } from '../../lib/schemas.js';
import { noStore } from '../../middleware/noStore.js';
import { validate } from '../../middleware/validate.js';
import { authenticate, currentUser, requireRole } from '../auth/auth.middleware.js';
import { listOrganizationsQuerySchema, reviewDecisionSchema } from './organizations.schemas.js';
import * as organizationsService from './organizations.service.js';

/** Organization review, mounted at /api/admin/organizations. Admin only. */
export const adminOrganizationsRouter = Router();

// Authentication and the role check run before validation, so other callers learn nothing
// about these routes beyond 401/403.
adminOrganizationsRouter.use(noStore, authenticate, requireRole('ADMIN'));

adminOrganizationsRouter.get(
  '/',
  validate({ query: listOrganizationsQuerySchema }),
  async (req, res) => {
    sendData(res, await organizationsService.list(req.query));
  },
);

adminOrganizationsRouter.get('/:id', validate({ params: idParamSchema }), async (req, res) => {
  sendData(res, await organizationsService.getDetail(req.params.id));
});

adminOrganizationsRouter.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: reviewDecisionSchema }),
  async (req, res) => {
    const organization = await organizationsService.decide(
      currentUser(res).id,
      req.params.id,
      req.body,
    );
    sendData(res, organization);
  },
);
