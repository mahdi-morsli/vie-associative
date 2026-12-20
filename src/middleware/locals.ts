import type { NextFunction, Request, Response } from 'express';
import { canManageAssociation } from '../utils/permissions';

export function viewLocals(req: Request, res: Response, next: NextFunction): void {
  res.locals.takeFlash = () => {
    const messages = req.session.flash ?? [];
    if (req.session.flash) delete req.session.flash;
    return messages;
  };
  res.locals.canManageAssociation = (ref: unknown) => canManageAssociation(req.user, ref);
  res.locals.currentPath = req.path;
  next();
}
