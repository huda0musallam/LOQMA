import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import { validate } from '../../middleware/validate.js';
import { getMember, requireMember } from '../auth/auth.middleware.js';
import { updateOrganizationSchema } from './organizations.schemas.js';
import * as organizationsService from './organizations.service.js';

export const organizationsRouter = Router();

// Resubmit the caller's organization details for review (pending or rejected organizations).
organizationsRouter.put(
  '/me',
  requireMember({ approved: false }),
  validate({ body: updateOrganizationSchema }),
  async (req, res) => {
    sendData(res, await organizationsService.resubmitMine(getMember(res), req.body));
  },
);
