import type { Request, Response } from 'express';
import { listManagedAssociations } from '../../services/association.service';
import {
  createEvent,
  deleteEvent,
  getManagedEvent,
  listManagedEvents,
  setPublished,
  updateEvent,
} from '../../services/event.service';
import { listForEvent, setStatus } from '../../services/registration.service';
import { EVENT_CATEGORIES } from '../../utils/constants';
import { ValidationError } from '../../utils/errors';
import { flash } from '../../utils/flash';
import { str } from '../../utils/validation';
import { param } from '../../utils/params';

async function renderForm(
  req: Request,
  res: Response,
  options: { mode: 'create' | 'edit'; event: unknown; errors?: Record<string, string>; status?: number },
): Promise<void> {
  const associations = await listManagedAssociations(req.user!);
  res.status(options.status ?? 200).render('admin/events/form', {
    title: options.mode === 'create' ? 'Nouvel événement' : "Modifier l'événement",
    section: 'events',
    mode: options.mode,
    event: options.event,
    errors: options.errors ?? {},
    associations,
    categories: EVENT_CATEGORIES,
  });
}

function formBody(req: Request): Record<string, unknown> {
  return { ...req.body, isPublished: req.body?.isPublished ? 'true' : 'false' };
}

export async function index(req: Request, res: Response): Promise<void> {
  const events = await listManagedEvents(req.user!);
  res.render('admin/events/index', { title: 'Événements', section: 'events', events });
}

export async function newForm(req: Request, res: Response): Promise<void> {
  const own = req.user!.association ? String(req.user!.association) : '';
  await renderForm(req, res, { mode: 'create', event: { association: own, capacity: 30 } });
}

export async function create(req: Request, res: Response): Promise<void> {
  try {
    const event = await createEvent(formBody(req), req.user!);
    flash(req, 'success', `Événement « ${event.title} » créé.`);
    res.redirect('/admin/events');
  } catch (err) {
    if (err instanceof ValidationError) {
      await renderForm(req, res, { mode: 'create', event: req.body, errors: err.fields, status: 422 });
      return;
    }
    throw err;
  }
}

export async function editForm(req: Request, res: Response): Promise<void> {
  const event = await getManagedEvent(param(req, 'id'), req.user!);
  await renderForm(req, res, { mode: 'edit', event });
}

export async function update(req: Request, res: Response): Promise<void> {
  try {
    const event = await updateEvent(param(req, 'id'), formBody(req), req.user!);
    flash(req, 'success', `Événement « ${event.title} » mis à jour.`);
    res.redirect('/admin/events');
  } catch (err) {
    if (err instanceof ValidationError) {
      const current = await getManagedEvent(param(req, 'id'), req.user!);
      await renderForm(req, res, {
        mode: 'edit',
        event: { ...req.body, _id: param(req, 'id'), registeredCount: current.registeredCount },
        errors: err.fields,
        status: 422,
      });
      return;
    }
    throw err;
  }
}

export async function togglePublish(req: Request, res: Response): Promise<void> {
  const current = await getManagedEvent(param(req, 'id'), req.user!);
  const event = await setPublished(param(req, 'id'), !current.isPublished, req.user!);
  flash(req, 'success', event.isPublished ? `« ${event.title} » est publié.` : `« ${event.title} » repasse en brouillon.`);
  res.redirect('/admin/events');
}

export async function remove(req: Request, res: Response): Promise<void> {
  await deleteEvent(param(req, 'id'), req.user!);
  flash(req, 'success', 'Événement supprimé, ainsi que ses inscriptions.');
  res.redirect('/admin/events');
}

export async function registrations(req: Request, res: Response): Promise<void> {
  const status = ['confirmed', 'cancelled'].includes(str(req.query.status)) ? str(req.query.status) : '';
  const { event, registrations: list } = await listForEvent(param(req, 'id'), req.user!, status);
  res.render('admin/events/registrations', { title: `Inscrits : ${event.title}`, section: 'events', event, registrations: list, status });
}

export async function cancelRegistration(req: Request, res: Response): Promise<void> {
  await getManagedEvent(param(req, 'id'), req.user!);
  await setStatus(param(req, 'registrationId'), 'cancelled', req.user!);
  flash(req, 'success', 'Inscription annulée, la place est de nouveau disponible.');
  res.redirect(`/admin/events/${encodeURIComponent(param(req, 'id'))}/registrations`);
}
