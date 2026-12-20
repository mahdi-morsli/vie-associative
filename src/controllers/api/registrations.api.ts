import type { Request, Response } from 'express';
import { REGISTRATION_STATUSES, RegistrationStatus } from '../../utils/constants';
import { BadRequestError } from '../../utils/errors';
import {
  getRegistration,
  listForActor,
  register,
  removeRegistration,
  setStatus,
} from '../../services/registration.service';
import { param } from '../../utils/params';

export async function list(req: Request, res: Response): Promise<void> {
  const page = await listForActor(req.user!, req.query);
  res.json({ data: page.items, meta: { total: page.total, page: page.page, pages: page.pages, limit: page.limit } });
}

export async function show(req: Request, res: Response): Promise<void> {
  res.json({ data: await getRegistration(param(req, 'id'), req.user!) });
}

export async function create(req: Request, res: Response): Promise<void> {
  res.status(201).json({ data: await register(req.user!, req.body?.event) });
}

export async function update(req: Request, res: Response): Promise<void> {
  const status = req.body?.status;
  if (!(REGISTRATION_STATUSES as readonly unknown[]).includes(status)) {
    throw new BadRequestError('Le champ « status » doit valoir « confirmed » ou « cancelled ».');
  }
  res.json({ data: await setStatus(param(req, 'id'), status as RegistrationStatus, req.user!) });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await removeRegistration(param(req, 'id'), req.user!);
  res.status(204).end();
}
