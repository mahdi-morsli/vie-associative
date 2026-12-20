import type { Request, Response } from 'express';
import { User } from '../../models/User';
import { listManagedAssociations } from '../../services/association.service';
import { deleteUser, listUsers, updateUser } from '../../services/user.service';
import { NotFoundError, ValidationError } from '../../utils/errors';
import { flash } from '../../utils/flash';
import { USER_ROLES } from '../../utils/constants';
import { isObjectId, str } from '../../utils/validation';
import { param } from '../../utils/params';

async function renderForm(
  req: Request,
  res: Response,
  target: unknown,
  errors: Record<string, string> = {},
  status = 200,
): Promise<void> {
  const associations = await listManagedAssociations(req.user!);
  res.status(status).render('admin/users/form', {
    title: "Modifier l'utilisateur",
    section: 'users',
    target,
    errors,
    associations,
    roles: USER_ROLES,
  });
}

export async function index(req: Request, res: Response): Promise<void> {
  const filters = { q: str(req.query.q), role: str(req.query.role) };
  const page = await listUsers(req.user!, { ...filters, page: req.query.page });
  res.render('admin/users/index', { title: 'Utilisateurs', section: 'users', page, filters, roles: USER_ROLES });
}

export async function editForm(req: Request, res: Response): Promise<void> {
  if (!isObjectId(param(req, 'id'))) throw new NotFoundError('Utilisateur introuvable.');
  const target = await User.findById(param(req, 'id'));
  if (!target) throw new NotFoundError('Utilisateur introuvable.');
  await renderForm(req, res, target);
}

export async function update(req: Request, res: Response): Promise<void> {
  try {
    const user = await updateUser(param(req, 'id'), { ...req.body, password: undefined }, req.user!);
    flash(req, 'success', `Compte de ${user.firstName} ${user.lastName} mis à jour.`);
    res.redirect('/admin/users');
  } catch (err) {
    if (err instanceof ValidationError) {
      await renderForm(req, res, { ...req.body, _id: param(req, 'id') }, err.fields, 422);
      return;
    }
    throw err;
  }
}

export async function remove(req: Request, res: Response): Promise<void> {
  if (param(req, 'id') === req.user!.id) {
    flash(req, 'error', 'Vous ne pouvez pas supprimer votre propre compte depuis le back-office.');
    res.redirect('/admin/users');
    return;
  }
  await deleteUser(param(req, 'id'), req.user!);
  flash(req, 'success', 'Compte supprimé, ainsi que ses inscriptions.');
  res.redirect('/admin/users');
}
