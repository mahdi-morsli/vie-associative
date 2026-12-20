import type { NextFunction, Request, Response } from 'express';
import { User } from '../models/User';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import { isAdmin, isStaff } from '../utils/permissions';

export async function loadUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = req.session.userId;
  if (userId) {
    const user = await User.findById(userId);
    if (user) req.user = user;
    else delete req.session.userId;
  }
  res.locals.currentUser = req.user ?? null;
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw new UnauthorizedError();
  next();
}

export function requireStaff(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw new UnauthorizedError();
  if (!isStaff(req.user)) throw new ForbiddenError("L'accès au back-office est réservé aux responsables associatifs et aux administrateurs.");
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw new UnauthorizedError();
  if (!isAdmin(req.user)) throw new ForbiddenError('Cette page est réservée aux administrateurs.');
  next();
}
