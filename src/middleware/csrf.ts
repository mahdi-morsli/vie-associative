import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError } from '../utils/errors';
import { newCsrfToken } from '../utils/session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function ensureCsrfToken(req: Request): string {
  req.session.csrfToken ??= newCsrfToken();
  return req.session.csrfToken;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  res.locals.csrfField = () => `<input type="hidden" name="_csrf" value="${ensureCsrfToken(req)}">`;
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  const fromBody = req.body && typeof req.body._csrf === 'string' ? req.body._csrf : undefined;
  const sent = fromBody ?? req.get('x-csrf-token');
  const expected = req.session.csrfToken;
  if (!expected || typeof sent !== 'string' || !safeEqual(sent, expected)) {
    throw new ForbiddenError('Jeton CSRF invalide ou manquant. Rechargez la page puis réessayez.');
  }
  next();
}
