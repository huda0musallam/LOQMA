import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import { idParamSchema } from '../../lib/schemas.js';
import { noStore } from '../../middleware/noStore.js';
import { validate } from '../../middleware/validate.js';
import {
  authenticate,
  currentUser,
  optionalAuthenticate,
  optionalUser,
  requireApprovedOrganization,
  requireRole,
} from '../auth/auth.middleware.js';
import {
  createDonationSchema,
  myDonationsQuerySchema,
  searchDonationsQuerySchema,
  updateDonationSchema,
} from './listings.schemas.js';
import * as listingsService from './listings.service.js';

/**
 * Food listings, mounted at /api/donations ("donation" is the name the API and the UI use).
 * Browsing is public; publishing and managing are for restaurants and bakeries.
 */
export const donationsRouter = Router();

// Quantities and statuses change from minute to minute: a stale copy leads to failed
// reservations, so nothing here may be cached.
donationsRouter.use(noStore);

const donor = requireRole('RESTAURANT', 'BAKERY');

donationsRouter.get('/', validate({ query: searchDonationsQuerySchema }), async (req, res) => {
  sendData(res, await listingsService.search(req.query));
});

// Declared before '/:id' so that "my" is not read as an id. The access checks are registered
// on their own: in one call TypeScript would type `req.query` from them, not from validate().
donationsRouter.get('/my', authenticate, donor);
donationsRouter.get('/my', validate({ query: myDonationsQuerySchema }), async (req, res) => {
  sendData(res, await listingsService.listMine(currentUser(res), req.query));
});

donationsRouter.get(
  '/:id',
  optionalAuthenticate,
  validate({ params: idParamSchema }),
  async (req, res) => {
    sendData(res, await listingsService.getDetail(optionalUser(res), req.params.id));
  },
);

donationsRouter.post(
  '/',
  authenticate,
  donor,
  requireApprovedOrganization,
  validate({ body: createDonationSchema }),
  async (req, res) => {
    sendData(res, await listingsService.create(currentUser(res), req.body), 201);
  },
);

donationsRouter.patch(
  '/:id',
  authenticate,
  donor,
  requireApprovedOrganization,
  validate({ params: idParamSchema, body: updateDonationSchema }),
  async (req, res) => {
    sendData(res, await listingsService.update(currentUser(res), req.params.id, req.body));
  },
);

// No approval check: withdrawing food must stay possible for a suspended organization.
donationsRouter.patch(
  '/:id/cancel',
  authenticate,
  donor,
  validate({ params: idParamSchema }),
  async (req, res) => {
    sendData(res, await listingsService.cancel(currentUser(res), req.params.id));
  },
);
