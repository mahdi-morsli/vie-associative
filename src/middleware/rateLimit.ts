import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
import { HttpError } from '../utils/errors';

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isTest ? 10000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new HttpError(429, 'Trop de tentatives. Réessayez dans quelques minutes.')),
});
