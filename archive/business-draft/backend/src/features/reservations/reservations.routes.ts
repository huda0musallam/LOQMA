import { Router } from 'express';
import { DONOR_TYPES } from '../../lib/authContext.js';
import { sendData } from '../../lib/http.js';
import { idParamSchema } from '../../lib/schemas.js';
import { validate } from '../../middleware/validate.js';
import { getAuth, getMember, requireAuth, requireMember } from '../auth/auth.middleware.js';
import {
  cancelReservationSchema,
  confirmReceiptSchema,
  myReservationsQuerySchema,
} from './reservations.schemas.js';
import * as reservationsService from './reservations.service.js';

export const reservationsRouter = Router();

// Members of suspended or pending organizations can still see and finish existing reservations.
const requireAnyMember = requireMember({ approved: false });

// Charity: its reservations. Donor: reservations on its listings.
reservationsRouter.get(
  '/',
  requireAnyMember,
  validate({ query: myReservationsQuerySchema }),
  async (req, res) => {
    sendData(res, await reservationsService.listMine(getMember(res), req.query));
  },
);

reservationsRouter.get('/:id', requireAuth, validate({ params: idParamSchema }), async (req, res) => {
  sendData(res, await reservationsService.getById(getAuth(res), req.params.id));
});

reservationsRouter.post(
  '/:id/cancel',
  requireAnyMember,
  validate({ params: idParamSchema, body: cancelReservationSchema }),
  async (req, res) => {
    sendData(res, await reservationsService.cancel(getMember(res), req.params.id, req.body.reason));
  },
);

reservationsRouter.post(
  '/:id/handover',
  requireMember({ types: DONOR_TYPES, approved: false }),
  validate({ params: idParamSchema }),
  async (req, res) => {
    sendData(res, await reservationsService.confirmHandover(getMember(res), req.params.id));
  },
);

reservationsRouter.post(
  '/:id/receipt',
  requireMember({ types: ['CHARITY'], approved: false }),
  validate({ params: idParamSchema, body: confirmReceiptSchema }),
  async (req, res) => {
    sendData(
      res,
      await reservationsService.confirmReceipt(getMember(res), req.params.id, req.body),
    );
  },
);
