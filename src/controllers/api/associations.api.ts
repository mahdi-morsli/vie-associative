import type { Request, Response } from 'express';
import {
  createAssociation,
  deleteAssociation,
  getAssociation,
  listManagedAssociations,
  listPublicAssociations,
  updateAssociation,
} from '../../services/association.service';
import { listEvents } from '../../services/event.service';
import { isAdmin } from '../../utils/permissions';
import { param } from '../../utils/params';

export async function list(req: Request, res: Response): Promise<void> {
  const data = isAdmin(req.user) ? await listManagedAssociations(req.user!) : await listPublicAssociations(req.query.q);
  res.json({ data });
}

export async function show(req: Request, res: Response): Promise<void> {
  res.json({ data: await getAssociation(param(req, 'id'), req.user) });
}

export async function create(req: Request, res: Response): Promise<void> {
  res.status(201).json({ data: await createAssociation(req.body ?? {}, req.user!) });
}

export async function update(req: Request, res: Response): Promise<void> {
  res.json({ data: await updateAssociation(param(req, 'id'), req.body ?? {}, req.user!) });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await deleteAssociation(param(req, 'id'), req.user!);
  res.status(204).end();
}

export async function events(req: Request, res: Response): Promise<void> {
  const association = await getAssociation(param(req, 'id'), req.user);
  const page = await listEvents({ ...req.query, association: String(association._id) }, req.user);
  res.json({ data: page.items, meta: { total: page.total, page: page.page, pages: page.pages, limit: page.limit } });
}
