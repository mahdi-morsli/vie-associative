import type { Request, Response } from 'express';
import { authenticate, registerStudent } from '../../services/auth.service';
import { UnauthorizedError, ValidationError } from '../../utils/errors';
import { flash } from '../../utils/flash';
import { endSession, safeNextPath, startSession } from '../../utils/session';
import { str } from '../../utils/validation';

export function showLogin(req: Request, res: Response): void {
  if (req.user) {
    res.redirect('/');
    return;
  }
  res.render('public/login', { title: 'Connexion', values: {}, error: null, next: safeNextPath(req.query.next, '') });
}

export async function login(req: Request, res: Response): Promise<void> {
  const next = safeNextPath(req.body?.next, '');
  try {
    const user = await authenticate(req.body?.email, req.body?.password);
    await startSession(req, user.id);
    flash(req, 'success', `Bienvenue, ${user.firstName}.`);
    res.redirect(next || (user.role === 'student' ? '/' : '/admin'));
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      res.status(401).render('public/login', { title: 'Connexion', values: { email: str(req.body?.email) }, error: err.message, next });
      return;
    }
    throw err;
  }
}

export function showRegister(req: Request, res: Response): void {
  if (req.user) {
    res.redirect('/');
    return;
  }
  res.render('public/register', { title: 'Créer un compte', values: {}, errors: {} });
}

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const user = await registerStudent(req.body ?? {});
    await startSession(req, user.id);
    flash(req, 'success', 'Votre compte a bien été créé. Vous pouvez maintenant vous inscrire aux événements.');
    res.redirect('/events');
  } catch (err) {
    if (err instanceof ValidationError) {
      const values = { firstName: str(req.body?.firstName), lastName: str(req.body?.lastName), email: str(req.body?.email) };
      res.status(422).render('public/register', { title: 'Créer un compte', values, errors: err.fields });
      return;
    }
    throw err;
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  await endSession(req);
  res.clearCookie('vie_asso.sid');
  res.redirect('/');
}
