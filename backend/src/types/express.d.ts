declare global {
  namespace Express {
    interface Locals {
      /** Set by the requestLogger middleware; echoed in the X-Request-Id header and error bodies. */
      requestId: string;
    }
  }
}

export {};
