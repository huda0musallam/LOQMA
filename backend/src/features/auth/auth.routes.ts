import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import { rateLimit } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { authenticate, currentUser } from './auth.middleware.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './auth.session.js';

const MINUTE_MS = 60_000;
const registerLimiter = rateLimit({ windowMs: 60 * MINUTE_MS, max: 10 });
const loginLimiter = rateLimit({ windowMs: 15 * MINUTE_MS, max: 20 });

export const authRouter = Router();

// Responses here describe one user's session and must never be stored by a cache.
authRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

authRouter.post(
  '/register',
  registerLimiter,
  validate({ body: registerSchema }),
  async (req, res) => {
    const { user, session } = await authService.register(req.body);
    setSessionCookie(res, session);
    sendData(res, user, 201);
  },
);

authRouter.post('/login', loginLimiter, validate({ body: loginSchema }), async (req, res) => {
  const { user, session } = await authService.login(req.body);
  setSessionCookie(res, session);
  sendData(res, user);
});

// No `authenticate` here: signing out must succeed even when the session has already expired.
authRouter.post('/logout', async (req, res) => {
  await authService.logout(readSessionToken(req));
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get('/me', authenticate, (_req, res) => {
  sendData(res, currentUser(res));
});
