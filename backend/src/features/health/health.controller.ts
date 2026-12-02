import type { RequestHandler } from 'express';
import { sendData } from '../../lib/http.js';
import { getHealthStatus, getReadinessStatus } from './health.service.js';

export const getHealth: RequestHandler = (_req, res) => {
  sendData(res, getHealthStatus());
};

export const getReadiness: RequestHandler = async (_req, res) => {
  sendData(res, await getReadinessStatus());
};
