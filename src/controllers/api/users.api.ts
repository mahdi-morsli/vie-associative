import type { Request, Response } from 'express';
import { createUser, deleteUser, getUser, listUsers, updateUser } from '../../services/user.service';
import { endSession } from '../../utils/session';
import { param } from '../../utils/params';

export async function list(req: Request, res: Response): Promise<void> {
  const page = await listUsers(req.user!, req.query);
  res.json({ data: page.items, meta: { total: page.total, page: page.page, pages: page.pages, limit: page.limit } });
}

export async function create(req: Request, res: Response): Promise<void> {
  const user = await createUser(req.body ?? {}, req.user!);
  res.status(201).json({ data: user });
}

export async function show(req: Request, res: Response): Promise<void> {
  res.json({ data: await getUser(param(req, 'id'), req.user!) });
}

export async function update(req: Request, res: Response): Promise<void> {
  res.json({ data: await updateUser(param(req, 'id'), req.body ?? {}, req.user!) });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const isSelf = param(req, 'id') === req.user!.id;
  await deleteUser(param(req, 'id'), req.user!);
  if (isSelf) {
    await endSession(req);
    res.clearCookie('vie_asso.sid');
  }
  res.status(204).end();
}
