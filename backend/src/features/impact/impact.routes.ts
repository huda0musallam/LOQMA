import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import * as impactService from './impact.service.js';

/** Public impact numbers, mounted at /api/impact. Totals only: nothing here identifies anyone. */
export const impactRouter = Router();

impactRouter.get('/today', async (_req, res) => {
  // The same answer for every visitor, shown on public pages: a minute-old number is fine and
  // spares the database a query per page view.
  res.setHeader('Cache-Control', 'public, max-age=60');
  sendData(res, await impactService.today());
});
