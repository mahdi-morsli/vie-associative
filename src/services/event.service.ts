import { FilterQuery, Types } from 'mongoose';
import { Association } from '../models/Association';
import { Event, EventDocument, IEvent } from '../models/Event';
import { Registration } from '../models/Registration';
import { UserDocument } from '../models/User';
import { EVENT_CATEGORIES, EventCategory } from '../utils/constants';
import { ForbiddenError, NotFoundError, ValidationError } from '../utils/errors';
import { mapSaveError } from '../utils/mongo';
import { Page, pageParams, toPage } from '../utils/pagination';
import { Actor, assertCanManageAssociation, isAdmin, isStaff } from '../utils/permissions';
import { FieldErrors, escapeRegex, idOf, isObjectId, parseDate, str, toBool, toInt } from '../utils/validation';

export interface EventInput {
  title?: string;
  description?: string;
  date?: Date;
  location?: string;
  capacity?: number;
  category?: EventCategory;
  association?: string;
  isPublished?: boolean;
}

export interface EventQuery {
  q?: unknown;
  category?: unknown;
  association?: unknown;
  when?: unknown;
  page?: unknown;
  limit?: unknown;
}

export function parseEventInput(body: Record<string, unknown>, options: { partial: boolean }): EventInput {
  const errors = new FieldErrors();
  const out: EventInput = {};
  const has = (key: string) => !options.partial || body[key] !== undefined;

  if (has('title')) {
    const v = str(body.title);
    if (v.length < 3 || v.length > 120) errors.add('title', 'Le titre doit contenir entre 3 et 120 caractères.');
    else out.title = v;
  }
  if (has('description')) {
    const v = str(body.description);
    if (v.length < 1 || v.length > 5000) errors.add('description', 'La description est obligatoire (5000 caractères maximum).');
    else out.description = v;
  }
  if (has('date')) {
    const d = parseDate(body.date);
    if (!d) errors.add('date', 'Date et heure invalides.');
    else out.date = d;
  }
  if (has('location')) {
    const v = str(body.location);
    if (v.length < 1 || v.length > 150) errors.add('location', 'Le lieu est obligatoire (150 caractères maximum).');
    else out.location = v;
  }
  if (has('capacity')) {
    const n = toInt(body.capacity);
    if (!Number.isInteger(n) || n < 1 || n > 10000) errors.add('capacity', 'La capacité doit être un entier entre 1 et 10 000.');
    else out.capacity = n;
  }
  if (has('category')) {
    const v = str(body.category);
    if (!(EVENT_CATEGORIES as readonly string[]).includes(v)) errors.add('category', 'Choisissez une catégorie valide.');
    else out.category = v as EventCategory;
  }
  if (body.association !== undefined) {
    const v = str(body.association);
    if (v && !isObjectId(v)) errors.add('association', 'Association invalide.');
    else if (v) out.association = v;
  }
  if (body.isPublished !== undefined) out.isPublished = toBool(body.isPublished);

  errors.throwIfAny();
  return out;
}

export async function visibilityFilter(actor?: Actor | null): Promise<FilterQuery<IEvent>> {
  if (isAdmin(actor)) return {};
  const activeIds = await Association.distinct('_id', { isActive: true });
  const publicFilter: FilterQuery<IEvent> = { isPublished: true, association: { $in: activeIds } };
  if (actor?.role === 'association_manager' && actor.association) {
    return { $or: [publicFilter, { association: actor.association as Types.ObjectId }] };
  }
  return publicFilter;
}

export async function listEvents(query: EventQuery, actor?: Actor | null): Promise<Page<EventDocument>> {
  const conditions: FilterQuery<IEvent>[] = [await visibilityFilter(actor)];

  const q = str(query.q);
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    conditions.push({ $or: [{ title: rx }, { description: rx }, { location: rx }] });
  }
  const category = str(query.category);
  if ((EVENT_CATEGORIES as readonly string[]).includes(category)) conditions.push({ category: category as EventCategory });
  const association = str(query.association);
  if (isObjectId(association)) conditions.push({ association: new Types.ObjectId(association) });

  const when = ['past', 'all'].includes(str(query.when)) ? str(query.when) : 'upcoming';
  const now = new Date();
  if (when === 'upcoming') conditions.push({ date: { $gte: now } });
  if (when === 'past') conditions.push({ date: { $lt: now } });

  const { page, limit, skip } = pageParams(query.page, query.limit, 9);
  const filter: FilterQuery<IEvent> = { $and: conditions };
  const [items, total] = await Promise.all([
    Event.find(filter)
      .sort({ date: when === 'past' ? -1 : 1 })
      .skip(skip)
      .limit(limit)
      .populate('association', 'name logoUrl isActive'),
    Event.countDocuments(filter),
  ]);
  return toPage(items, total, page, limit);
}

export async function listUpcomingForAssociation(associationId: unknown, limit = 20): Promise<EventDocument[]> {
  return Event.find({ association: associationId as Types.ObjectId, isPublished: true, date: { $gte: new Date() } })
    .sort({ date: 1 })
    .limit(limit);
}

export async function getEvent(id: string, actor?: Actor | null): Promise<EventDocument> {
  if (!isObjectId(id)) throw new NotFoundError('Événement introuvable.');
  const event = await Event.findOne({ $and: [{ _id: id }, await visibilityFilter(actor)] }).populate('association');
  if (!event) throw new NotFoundError('Événement introuvable.');
  return event;
}

function managedScope(actor: Actor): FilterQuery<IEvent> | null {
  if (isAdmin(actor)) return {};
  if (actor.role === 'association_manager' && actor.association) {
    return { association: actor.association as Types.ObjectId };
  }
  return null;
}

export async function listManagedEvents(actor: Actor): Promise<EventDocument[]> {
  const scope = managedScope(actor);
  if (!scope) return [];
  return Event.find(scope).sort({ date: -1 }).limit(300).populate('association', 'name');
}

export async function managedStats(actor: Actor): Promise<{ total: number; published: number; upcoming: number; registrations: number }> {
  const scope = managedScope(actor);
  if (!scope) return { total: 0, published: 0, upcoming: 0, registrations: 0 };
  const [total, published, upcoming, seats] = await Promise.all([
    Event.countDocuments(scope),
    Event.countDocuments({ ...scope, isPublished: true }),
    Event.countDocuments({ ...scope, date: { $gte: new Date() } }),
    Event.aggregate<{ total: number }>([{ $match: scope }, { $group: { _id: null, total: { $sum: '$registeredCount' } } }]),
  ]);
  return { total, published, upcoming, registrations: seats[0]?.total ?? 0 };
}

export async function listUpcomingManaged(actor: Actor, limit = 6): Promise<EventDocument[]> {
  const scope = managedScope(actor);
  if (!scope) return [];
  return Event.find({ ...scope, date: { $gte: new Date() } })
    .sort({ date: 1 })
    .limit(limit)
    .populate('association', 'name');
}

export async function getManagedEvent(id: string, actor: Actor): Promise<EventDocument> {
  if (!isObjectId(id)) throw new NotFoundError('Événement introuvable.');
  const event = await Event.findById(id);
  if (!event) throw new NotFoundError('Événement introuvable.');
  assertCanManageAssociation(actor, event.association);
  return event;
}

async function assertUsableAssociation(associationId: string): Promise<Types.ObjectId> {
  const association = await Association.findById(associationId);
  if (!association) throw new ValidationError({ association: 'Association introuvable.' });
  if (!association.isActive) throw new ValidationError({ association: 'Cette association est désactivée.' });
  return association._id;
}

export async function createEvent(body: Record<string, unknown>, actor: UserDocument): Promise<EventDocument> {
  if (!isStaff(actor)) throw new ForbiddenError('Seuls les responsables associatifs et les administrateurs peuvent créer un événement.');
  const input = parseEventInput(body, { partial: false });

  const requested = isAdmin(actor) ? input.association : actor.association ? idOf(actor.association) : undefined;
  if (!requested) throw new ValidationError({ association: "Choisissez l'association organisatrice." });
  const associationId = await assertUsableAssociation(requested);

  if (input.date && input.date.getTime() <= Date.now()) {
    throw new ValidationError({ date: 'La date de l’événement doit être dans le futur.' });
  }

  const event = new Event({ ...input, association: associationId, createdBy: actor._id, registeredCount: 0 });
  try {
    return await event.save();
  } catch (err) {
    throw mapSaveError(err);
  }
}

export async function updateEvent(id: string, body: Record<string, unknown>, actor: UserDocument): Promise<EventDocument> {
  const event = await getManagedEvent(id, actor);
  const input = parseEventInput(body, { partial: true });

  if (input.capacity !== undefined && input.capacity < event.registeredCount) {
    throw new ValidationError({
      capacity: `${event.registeredCount} personne(s) sont déjà inscrites : la capacité ne peut pas être inférieure.`,
    });
  }
  if (input.date && input.date.getTime() !== event.date.getTime() && input.date.getTime() <= Date.now()) {
    throw new ValidationError({ date: 'La nouvelle date doit être dans le futur.' });
  }
  if (input.association !== undefined) {
    if (!isAdmin(actor)) delete input.association;
    else if (input.association !== idOf(event.association)) await assertUsableAssociation(input.association);
  }

  event.set(input);
  try {
    return await event.save();
  } catch (err) {
    throw mapSaveError(err);
  }
}

export async function setPublished(id: string, published: boolean, actor: Actor): Promise<EventDocument> {
  const event = await getManagedEvent(id, actor);
  event.isPublished = published;
  return event.save();
}

export async function deleteEvent(id: string, actor: Actor): Promise<void> {
  const event = await getManagedEvent(id, actor);
  await Registration.deleteMany({ event: event._id });
  await event.deleteOne();
}
