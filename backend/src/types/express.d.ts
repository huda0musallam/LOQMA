import type { AuthContext } from '../features/auth/auth.service.js';

declare global {
  namespace Express {
    interface Locals {
      /** Set by the requestLogger middleware; echoed in the X-Request-Id header and error bodies. */
      requestId: string;
      /** Set by the authenticate middleware (features/auth); absent on public routes. */
      auth?: AuthContext;
    }
  }
}

export {};
