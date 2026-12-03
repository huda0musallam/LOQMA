import { Router } from 'express';
import { parseCookies } from '../../lib/cookies.js';
import { sendData } from '../../lib/http.js';
import { rateLimit } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { getAuth, requireAuth } from './auth.middleware.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';
import { SESSION_COOKIE, clearSessionCookie, setSessionCookie } from './session.cookie.js';

export const authRouter = Router();

// 10 attempts per 15 minutes per IP for each sensitive endpoint.
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
const registerLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });

authRouter.post('/register', registerLimit, validate({ body: registerSchema }), async (req, res) => {
  const session = await authService.register(req.body);
  setSessionCookie(res, session.token, session.expiresAt);
  sendData(res, await authService.getMe(session.userId), 201);
});

authRouter.post('/login', loginLimit, validate({ body: loginSchema }), async (req, res) => {
  const session = await authService.login(req.body);
  setSessionCookie(res, session.token, session.expiresAt);
  sendData(res, await authService.getMe(session.userId));
});

authRouter.post('/logout', async (req, res) => {
  await authService.logout(parseCookies(req.headers.cookie)[SESSION_COOKIE]);
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (_req, res) => {
  sendData(res, await authService.getMe(getAuth(res).userId));
});
