import { Router } from 'express';
import { sendData } from '../../lib/http.js';
import * as impactService from './impact.service.js';

export const impactRouter = Router();

// Public: aggregate figures only, no organization or personal data.
impactRouter.get('/', async (_req, res) => {
  sendData(res, await impactService.getImpact());
});
