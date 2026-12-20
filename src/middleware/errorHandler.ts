import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { BadRequestError, HttpError, NotFoundError } from '../utils/errors';
import { flash } from '../utils/flash';
import { isDuplicateKeyError, mapSaveError } from '../utils/mongo';

export function isApiRequest(req: Request): boolean {
  return req.originalUrl === '/api' || req.originalUrl.startsWith('/api/');
}

function normalize(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof mongoose.Error.ValidationError || isDuplicateKeyError(err)) {
    const mapped = mapSaveError(err);
    if (mapped instanceof HttpError) return mapped;
  }
  if (err instanceof mongoose.Error.CastError) return new BadRequestError('Identifiant ou valeur invalide.');
  const type = (err as { type?: string } | null)?.type;
  if (type === 'entity.parse.failed') return new BadRequestError('Le corps de la requête n’est pas un JSON valide.');
  if (type === 'entity.too.large') return new HttpError(413, 'Le corps de la requête est trop volumineux.');
  return new HttpError(500, 'Une erreur inattendue est survenue.');
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(isApiRequest(req) ? 'Route inconnue.' : 'Cette page n’existe pas.'));
}

export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }
  const error = normalize(err);
  if (error.status >= 500 && !env.isTest) console.error(err);

  if (isApiRequest(req)) {
    res.status(error.status).json({ error: { status: error.status, message: error.message, details: error.details } });
    return;
  }

  if (error.status === 401) {
    flash(req, 'info', 'Connectez-vous pour continuer.');
    const target = req.method === 'GET' ? `/login?next=${encodeURIComponent(req.originalUrl)}` : '/login';
    res.redirect(target);
    return;
  }

  res.locals.currentUser ??= null;
  res.locals.csrfField ??= () => '';
  res.locals.takeFlash ??= () => [];
  res.locals.currentPath ??= req.path;

  const titles: Record<number, string> = {
    403: 'Accès refusé',
    404: 'Page introuvable',
    413: 'Requête trop volumineuse',
    429: 'Trop de tentatives',
  };
  res.status(error.status).render('error', {
    title: titles[error.status] ?? 'Une erreur est survenue',
    status: error.status,
    message: error.message,
    details: error.details ?? null,
  });
}
