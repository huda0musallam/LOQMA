import express, { Router } from 'express';
import { DONOR_TYPES } from '../../lib/authContext.js';
import { sendData } from '../../lib/http.js';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '../../lib/imageType.js';
import { idParamSchema } from '../../lib/schemas.js';
import { validate } from '../../middleware/validate.js';
import { getAuth, getMember, requireAuth, requireMember } from '../auth/auth.middleware.js';
import { createReservationSchema } from '../reservations/reservations.schemas.js';
import * as reservationsService from '../reservations/reservations.service.js';
import {
  closeListingSchema,
  createListingSchema,
  listingStatusQuerySchema,
  searchListingsQuerySchema,
  updateListingSchema,
} from './listings.schemas.js';
import * as listingsService from './listings.service.js';

export const listingsRouter = Router();

const requireDonor = requireMember({ types: DONOR_TYPES });
const requireCharity = requireMember({ types: ['CHARITY'] });

// Charities browse reservable listings.
listingsRouter.get(
  '/',
  requireCharity,
  validate({ query: searchListingsQuerySchema }),
  async (req, res) => {
    sendData(res, await listingsService.search(req.query));
  },
);

// A donor's own listings (any verification status, so pending donors see an empty list).
listingsRouter.get(
  '/mine',
  requireMember({ types: DONOR_TYPES, approved: false }),
  validate({ query: listingStatusQuerySchema }),
  async (req, res) => {
    sendData(
      res,
      await listingsService.list({ ...req.query, organizationId: getMember(res).organization.id }),
    );
  },
);

listingsRouter.post('/', requireDonor, validate({ body: createListingSchema }), async (req, res) => {
  sendData(res, await listingsService.create(getMember(res), req.body), 201);
});

listingsRouter.get('/:id', requireAuth, validate({ params: idParamSchema }), async (req, res) => {
  sendData(res, await listingsService.getDetail(getAuth(res), req.params.id));
});

listingsRouter.patch(
  '/:id',
  requireDonor,
  validate({ params: idParamSchema, body: updateListingSchema }),
  async (req, res) => {
    sendData(res, await listingsService.update(getMember(res), req.params.id, req.body));
  },
);

// Raw image upload (Content-Type: image/jpeg | image/png | image/webp). Authorisation runs
// before the body is read; the real type is checked from the bytes in the service.
listingsRouter.put(
  '/:id/image',
  requireDonor,
  validate({ params: idParamSchema }),
  express.raw({ type: [...ALLOWED_IMAGE_TYPES], limit: MAX_IMAGE_BYTES }),
  async (req, res) => {
    sendData(res, await listingsService.uploadImage(getMember(res), req.params.id, req.body));
  },
);

listingsRouter.get(
  '/:id/image',
  requireAuth,
  validate({ params: idParamSchema }),
  async (req, res) => {
    const image = await listingsService.getImage(getAuth(res), req.params.id);
    res.setHeader('Content-Type', image.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Disposition', 'inline; filename="listing-image"');
    res.send(Buffer.from(image.data));
  },
);

listingsRouter.post(
  '/:id/cancel',
  requireMember({ types: DONOR_TYPES, approved: false }),
  validate({ params: idParamSchema, body: closeListingSchema }),
  async (req, res) => {
    sendData(res, await listingsService.cancel(getMember(res), req.params.id, req.body.reason));
  },
);

// A charity reserves part (or all) of the remaining quantity: held immediately.
listingsRouter.post(
  '/:id/reservations',
  requireCharity,
  validate({ params: idParamSchema, body: createReservationSchema }),
  async (req, res) => {
    sendData(
      res,
      await reservationsService.reserve(getMember(res), req.params.id, req.body.quantity),
      201,
    );
  },
);
