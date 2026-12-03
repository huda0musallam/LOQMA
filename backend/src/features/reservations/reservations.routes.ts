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
  adminReservationsQuerySchema,
  confirmReceiptSchema,
  createReservationSchema,
  myReservationsQuerySchema,
} from './reservations.schemas.js';
import * as reservationsService from './reservations.service.js';

/**
 * Reservations, mounted at /api/reservations. Nothing here is public: a reservation carries the
 * contact details of its two parties.
 */
export const reservationsRouter = Router();

reservationsRouter.use(noStore, authenticate);

const charity = requireRole('CHARITY');
// DONOR: a donor whose profile is not completed. See listings.routes.ts.
const donor = requireRole('DONOR', 'RESTAURANT', 'BAKERY');

reservationsRouter.post(
  '/',
  charity,
  requireApprovedOrganization,
  validate({ body: createReservationSchema }),
  async (req, res) => {
    sendData(res, await reservationsService.create(currentUser(res), req.body), 201);
  },
);

// Declared before '/:id' so that "my" is not read as an id. The role check is registered on its
// own: in one call TypeScript would type `req.query` from it, not from validate().
reservationsRouter.get('/my', requireRole('CHARITY', 'DONOR', 'RESTAURANT', 'BAKERY'));
reservationsRouter.get('/my', validate({ query: myReservationsQuerySchema }), async (req, res) => {
  sendData(res, await reservationsService.listMine(currentUser(res), req.query));
});

// Open to every role; the service shows a reservation to its parties and to admins only.
reservationsRouter.get('/:id', validate({ params: idParamSchema }), async (req, res) => {
  sendData(res, await reservationsService.getDetail(currentUser(res), req.params.id));
});

// No approval check on cancelling and on confirming a receipt: a suspended charity must still be
// able to release food it will not collect, and to record what it already received.
reservationsRouter.patch(
  '/:id/cancel',
  charity,
  validate({ params: idParamSchema }),
  async (req, res) => {
    sendData(res, await reservationsService.cancel(currentUser(res), req.params.id));
  },
);

reservationsRouter.patch(
  '/:id/handover',
  donor,
  requireApprovedOrganization,
  validate({ params: idParamSchema }),
  async (req, res) => {
    sendData(res, await reservationsService.handover(currentUser(res), req.params.id));
  },
);

reservationsRouter.patch(
  '/:id/receive',
  charity,
  validate({ params: idParamSchema, body: confirmReceiptSchema }),
  async (req, res) => {
    sendData(res, await reservationsService.receive(currentUser(res), req.params.id, req.body));
  },
);

/**
 * Admin oversight of reservations, mounted at /api/admin/reservations. Admin only, read only.
 * One reservation is read through GET /api/reservations/:id, which admins may use.
 */
export const adminReservationsRouter = Router();

adminReservationsRouter.use(noStore, authenticate, requireRole('ADMIN'));

adminReservationsRouter.get(
  '/',
  validate({ query: adminReservationsQuerySchema }),
  async (req, res) => {
    sendData(res, await reservationsService.listForAdmin(req.query));
  },
);
