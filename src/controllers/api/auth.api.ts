import type { Request, Response } from 'express';
import { ensureCsrfToken } from '../../middleware/csrf';
import { authenticate, registerStudent } from '../../services/auth.service';
import { endSession, startSession } from '../../utils/session';

export function csrf(req: Request, res: Response): void {
  res.json({ data: { csrfToken: ensureCsrfToken(req) } });
}

export async function register(req: Request, res: Response): Promise<void> {
  const user = await registerStudent(req.body ?? {});
  const csrfToken = await startSession(req, user.id);
  res.status(201).json({ data: user, meta: { csrfToken } });
}

export async function login(req: Request, res: Response): Promise<void> {
  const user = await authenticate(req.body?.email, req.body?.password);
  const csrfToken = await startSession(req, user.id);
  res.json({ data: user, meta: { csrfToken } });
}

export async function logout(req: Request, res: Response): Promise<void> {
  await endSession(req);
  res.clearCookie('vie_asso.sid');
  res.status(204).end();
}

export function me(req: Request, res: Response): void {
  res.json({ data: req.user });
}
