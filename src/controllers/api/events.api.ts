import type { Request, Response } from 'express';
import { createEvent, deleteEvent, getEvent, listEvents, updateEvent } from '../../services/event.service';
import { listForEvent } from '../../services/registration.service';
import { param } from '../../utils/params';

export async function list(req: Request, res: Response): Promise<void> {
  const page = await listEvents(req.query, req.user);
  res.json({ data: page.items, meta: { total: page.total, page: page.page, pages: page.pages, limit: page.limit } });
}

export async function show(req: Request, res: Response): Promise<void> {
  res.json({ data: await getEvent(param(req, 'id'), req.user) });
}

export async function create(req: Request, res: Response): Promise<void> {
  res.status(201).json({ data: await createEvent(req.body ?? {}, req.user!) });
}

export async function update(req: Request, res: Response): Promise<void> {
  res.json({ data: await updateEvent(param(req, 'id'), req.body ?? {}, req.user!) });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await deleteEvent(param(req, 'id'), req.user!);
  res.status(204).end();
}

export async function registrations(req: Request, res: Response): Promise<void> {
  const { registrations: list } = await listForEvent(param(req, 'id'), req.user!, req.query.status);
  res.json({ data: list });
}
