import type { Request, Response } from 'express';
import { Registration } from '../../models/Registration';
import { EVENT_CATEGORIES } from '../../utils/constants';
import { ConflictError } from '../../utils/errors';
import { flash } from '../../utils/flash';
import { safeNextPath } from '../../utils/session';
import { str } from '../../utils/validation';
import { getAssociation, listPublicAssociations } from '../../services/association.service';
import { getEvent, listEvents, listUpcomingForAssociation } from '../../services/event.service';
import { cancelOwn, listForUser, register } from '../../services/registration.service';
import { param } from '../../utils/params';

export async function home(req: Request, res: Response): Promise<void> {
  const [upcoming, associations] = await Promise.all([
    listEvents({ when: 'upcoming', limit: 8 }, req.user),
    listPublicAssociations(),
  ]);
  res.render('public/home', { title: 'Accueil', events: upcoming.items, total: upcoming.total, associations: associations.slice(0, 8) });
}

export async function events(req: Request, res: Response): Promise<void> {
  const filters = {
    q: str(req.query.q),
    category: str(req.query.category),
    association: str(req.query.association),
    when: ['past', 'all'].includes(str(req.query.when)) ? str(req.query.when) : 'upcoming',
  };
  const [page, associations] = await Promise.all([
    listEvents({ ...filters, page: req.query.page }, req.user),
    listPublicAssociations(),
  ]);
  res.render('public/events', { title: 'Événements', page, filters, associations, categories: EVENT_CATEGORIES });
}

export async function eventDetail(req: Request, res: Response): Promise<void> {
  const event = await getEvent(param(req, 'id'), req.user);
  const registration = req.user ? await Registration.findOne({ user: req.user._id, event: event._id }) : null;
  res.render('public/event-detail', { title: event.title, event, registration });
}

export async function associations(req: Request, res: Response): Promise<void> {
  const list = await listPublicAssociations(req.query.q);
  res.render('public/associations', { title: 'Associations', associations: list, q: str(req.query.q) });
}

export async function associationDetail(req: Request, res: Response): Promise<void> {
  const association = await getAssociation(param(req, 'id'), req.user);
  const upcoming = await listUpcomingForAssociation(association._id);
  res.render('public/association-detail', { title: association.name, association, events: upcoming });
}

export async function myRegistrations(req: Request, res: Response): Promise<void> {
  const registrations = await listForUser(req.user!._id);
  const now = Date.now();
  const upcoming = registrations.filter((r) => r.status === 'confirmed' && (r.event as unknown as { date: Date }).date.getTime() >= now);
  const history = registrations.filter((r) => !upcoming.includes(r));
  res.render('public/my-registrations', { title: 'Mes inscriptions', upcoming, history });
}

export async function registerToEvent(req: Request, res: Response): Promise<void> {
  try {
    await register(req.user!, param(req, 'id'));
    flash(req, 'success', 'Votre inscription est confirmée.');
  } catch (err) {
    if (!(err instanceof ConflictError)) throw err;
    flash(req, 'error', err.message);
  }
  res.redirect(`/events/${encodeURIComponent(param(req, 'id'))}`);
}

export async function cancelRegistration(req: Request, res: Response): Promise<void> {
  await cancelOwn(req.user!, param(req, 'id'));
  flash(req, 'success', 'Votre inscription a été annulée.');
  res.redirect(safeNextPath(req.body?.next, `/events/${encodeURIComponent(param(req, 'id'))}`));
}
