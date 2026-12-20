import type { Request, Response } from 'express';
import {
  createAssociation,
  getManagedAssociation,
  listManagedAssociations,
  setAssociationActive,
  updateAssociation,
} from '../../services/association.service';
import { ValidationError } from '../../utils/errors';
import { flash } from '../../utils/flash';
import { assertAdmin } from '../../utils/permissions';
import { param } from '../../utils/params';

function renderForm(res: Response, options: { mode: 'create' | 'edit'; association: unknown; errors?: Record<string, string>; status?: number }): void {
  res.status(options.status ?? 200).render('admin/associations/form', {
    title: options.mode === 'create' ? 'Nouvelle association' : "Modifier l'association",
    section: 'associations',
    mode: options.mode,
    association: options.association,
    errors: options.errors ?? {},
  });
}

export async function index(req: Request, res: Response): Promise<void> {
  const associations = await listManagedAssociations(req.user!);
  res.render('admin/associations/index', { title: 'Associations', section: 'associations', associations });
}

export function newForm(req: Request, res: Response): void {
  assertAdmin(req.user);
  renderForm(res, { mode: 'create', association: {} });
}

export async function create(req: Request, res: Response): Promise<void> {
  try {
    await createAssociation({ ...req.body, isActive: true }, req.user!);
    flash(req, 'success', 'Association créée.');
    res.redirect('/admin/associations');
  } catch (err) {
    if (err instanceof ValidationError) {
      renderForm(res, { mode: 'create', association: req.body, errors: err.fields, status: 422 });
      return;
    }
    throw err;
  }
}

export async function editForm(req: Request, res: Response): Promise<void> {
  const association = await getManagedAssociation(param(req, 'id'), req.user!);
  renderForm(res, { mode: 'edit', association });
}

export async function update(req: Request, res: Response): Promise<void> {
  try {
    await updateAssociation(param(req, 'id'), { ...req.body, isActive: undefined }, req.user!);
    flash(req, 'success', 'Association mise à jour.');
    res.redirect('/admin/associations');
  } catch (err) {
    if (err instanceof ValidationError) {
      renderForm(res, { mode: 'edit', association: { ...req.body, _id: param(req, 'id') }, errors: err.fields, status: 422 });
      return;
    }
    throw err;
  }
}

export async function toggleActive(req: Request, res: Response): Promise<void> {
  const current = await getManagedAssociation(param(req, 'id'), req.user!);
  const updated = await setAssociationActive(param(req, 'id'), !current.isActive, req.user!);
  flash(req, 'success', updated.isActive ? `« ${updated.name} » est de nouveau active.` : `« ${updated.name} » est désactivée : ses événements ne sont plus visibles du public.`);
  res.redirect('/admin/associations');
}
