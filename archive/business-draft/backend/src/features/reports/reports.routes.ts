import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import { paginationShape } from '../../lib/schemas.js';
import { validate } from '../../middleware/validate.js';
import { getMember, requireMember } from '../auth/auth.middleware.js';
import { z } from 'zod';
import { createReportSchema } from './reports.schemas.js';
import * as reportsService from './reports.service.js';

export const reportsRouter = Router();

// Members of approved organizations file reports about listings, reservations or organizations.
reportsRouter.post('/', requireMember(), validate({ body: createReportSchema }), async (req, res) => {
  sendData(res, await reportsService.create(getMember(res), req.body), 201);
});

// Reports the caller filed, with their review status.
reportsRouter.get(
  '/mine',
  requireMember({ approved: false }),
  validate({ query: z.object(paginationShape) }),
  async (req, res) => {
    sendData(res, await reportsService.list({ ...req.query, reporterId: getMember(res).userId }));
  },
);
