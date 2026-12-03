import express, { Router, type RequestHandler } from 'express';
import { sendData } from '../../lib/http.js';
import { MAX_IMAGE_BYTES } from '../../lib/imageType.js';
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
  adminDonationsQuerySchema,
  createDonationSchema,
  myDonationsQuerySchema,
  removeDonationSchema,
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

// DONOR is a donor that has not chosen its establishment type yet: it passes the role check and
// is stopped, where it matters, by requireApprovedOrganization (403 PROFILE_INCOMPLETE).
const donor = requireRole('DONOR', 'RESTAURANT', 'BAKERY');

// The photo is sent as the raw request body. Every content type is read as bytes (JSON was
// already parsed by the app and is refused by the service); the type is decided from the
// bytes themselves, never from the client's Content-Type.
const readRawBody = express.raw({ type: () => true, limit: MAX_IMAGE_BYTES });

const imageBody: RequestHandler = (req, res, next) => {
  readRawBody(req, res, (error?: unknown) => {
    const tooLarge = typeof error === 'object' && error !== null && 'status' in error;
    next(tooLarge && error.status === 413 ? listingsService.imageTooLarge() : error);
  });
};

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

// ── Photo ────────────────────────────────────────────────────────────────────────────────

// The access checks run before the body is read, so only an approved donor can make the
// server buffer an upload.
donationsRouter.put(
  '/:id/image',
  authenticate,
  donor,
  requireApprovedOrganization,
  validate({ params: idParamSchema }),
  imageBody,
  async (req, res) => {
    sendData(res, await listingsService.setImage(currentUser(res), req.params.id, req.body));
  },
);

donationsRouter.get(
  '/:id/image',
  optionalAuthenticate,
  validate({ params: idParamSchema }),
  async (req, res) => {
    const image = await listingsService.getImage(optionalUser(res), req.params.id);
    res
      .status(200)
      .set({
        'Content-Type': image.mimeType,
        'Content-Length': String(image.data.byteLength),
        'Content-Disposition': 'inline',
        // The URL carries a version, so the browser may keep its copy. Not a shared cache:
        // some photos are visible to their owner only.
        'Cache-Control': 'private, max-age=3600',
        // helmet defaults to same-origin, which would stop the frontend (another origin) from
        // showing the photo in an <img>.
        'Cross-Origin-Resource-Policy': 'cross-origin',
      })
      .end(image.data);
  },
);

// No approval check, like cancelling: removing a photo must always stay possible.
donationsRouter.delete(
  '/:id/image',
  authenticate,
  donor,
  validate({ params: idParamSchema }),
  async (req, res) => {
    await listingsService.removeImage(currentUser(res), req.params.id);
    res.status(204).end();
  },
);

// ── Admin oversight ──────────────────────────────────────────────────────────────────────

/**
 * Admin oversight of donations, mounted at /api/admin/donations. Admin only. One donation is
 * read through GET /api/donations/:id, which shows everything to admins.
 */
export const adminDonationsRouter = Router();

adminDonationsRouter.use(noStore, authenticate, requireRole('ADMIN'));

adminDonationsRouter.get('/', validate({ query: adminDonationsQuerySchema }), async (req, res) => {
  sendData(res, await listingsService.listForAdmin(req.query));
});

adminDonationsRouter.patch(
  '/:id/remove',
  validate({ params: idParamSchema, body: removeDonationSchema }),
  async (req, res) => {
    sendData(res, await listingsService.remove(currentUser(res), req.params.id, req.body));
  },
);
