import { FilterQuery, Types } from 'mongoose';
import { Association } from '../models/Association';
import { Event, EventDocument } from '../models/Event';
import { IRegistration, Registration, RegistrationDocument } from '../models/Registration';
import { UserDocument } from '../models/User';
import { REGISTRATION_STATUSES, RegistrationStatus } from '../utils/constants';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';
import { isDuplicateKeyError } from '../utils/mongo';
import { Page, pageParams, toPage } from '../utils/pagination';
import { canManageAssociation, isAdmin } from '../utils/permissions';
import { idOf, isObjectId, str } from '../utils/validation';
import { getManagedEvent } from './event.service';

async function reserveSeat(event: { _id: Types.ObjectId }): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await Event.findById(event._id).select('capacity registeredCount');
    if (!current || current.registeredCount >= current.capacity) return false;
    const updated = await Event.findOneAndUpdate(
      { _id: current._id, capacity: current.capacity, registeredCount: { $lt: current.capacity } },
      { $inc: { registeredCount: 1 } },
    );
    if (updated) return true;
  }
  return false;
}

export async function releaseSeat(eventId: unknown): Promise<void> {
  await Event.updateOne({ _id: eventId as Types.ObjectId, registeredCount: { $gt: 0 } }, { $inc: { registeredCount: -1 } });
}

export async function register(actor: UserDocument, eventId: unknown): Promise<RegistrationDocument> {
  if (!isObjectId(eventId)) throw new NotFoundError('Événement introuvable.');
  const event = await Event.findById(eventId);
  const association = event ? await Association.findById(event.association) : null;
  if (!event || !event.isPublished || !association?.isActive) throw new NotFoundError('Événement introuvable.');
  if (event.date.getTime() <= Date.now()) throw new ConflictError('Cet événement est passé : les inscriptions sont closes.');

  const existing = await Registration.findOne({ user: actor._id, event: event._id });
  if (existing?.status === 'confirmed') throw new ConflictError('Vous êtes déjà inscrit à cet événement.');
  if (!(await reserveSeat(event))) throw new ConflictError('Cet événement est complet.');

  try {
    if (existing) {
      const reactivated = await Registration.findOneAndUpdate(
        { _id: existing._id, status: 'cancelled' },
        { status: 'confirmed', registeredAt: new Date(), cancelledAt: null },
        { new: true },
      );
      if (!reactivated) throw new ConflictError('Vous êtes déjà inscrit à cet événement.');
      return reactivated;
    }
    return await Registration.create({ user: actor._id, event: event._id });
  } catch (err) {
    await releaseSeat(event._id);
    if (isDuplicateKeyError(err)) throw new ConflictError('Vous êtes déjà inscrit à cet événement.');
    throw err;
  }
}

async function loadAuthorized(id: unknown, actor: UserDocument) {
  if (!isObjectId(id)) throw new NotFoundError('Inscription introuvable.');
  const registration = await Registration.findById(id);
  if (!registration) throw new NotFoundError('Inscription introuvable.');
  const event = await Event.findById(registration.event);
  if (!event) throw new NotFoundError('Inscription introuvable.');
  const isOwner = idOf(registration.user) === String(actor._id);
  const canManage = canManageAssociation(actor, event.association);
  if (!isOwner && !canManage) throw new NotFoundError('Inscription introuvable.');
  return { registration, event, isOwner, canManage };
}

export async function getRegistration(id: unknown, actor: UserDocument): Promise<RegistrationDocument> {
  const { registration } = await loadAuthorized(id, actor);
  return registration.populate([
    { path: 'user', select: 'firstName lastName email' },
    { path: 'event', select: 'title date location association' },
  ]);
}

export async function setStatus(id: unknown, status: RegistrationStatus, actor: UserDocument): Promise<RegistrationDocument> {
  const { registration, event, canManage } = await loadAuthorized(id, actor);
  if (registration.status === status) return registration;

  if (status === 'cancelled') {
    const updated = await Registration.findOneAndUpdate(
      { _id: registration._id, status: 'confirmed' },
      { status: 'cancelled', cancelledAt: new Date() },
      { new: true },
    );
    if (updated) await releaseSeat(event._id);
    return updated ?? registration;
  }

  if (!canManage) throw new ForbiddenError('Seul un responsable de l’association peut réactiver une inscription.');
  if (event.date.getTime() <= Date.now()) throw new ConflictError('Cet événement est passé.');
  if (!(await reserveSeat(event))) throw new ConflictError('Cet événement est complet.');
  const updated = await Registration.findOneAndUpdate(
    { _id: registration._id, status: 'cancelled' },
    { status: 'confirmed', registeredAt: new Date(), cancelledAt: null },
    { new: true },
  );
  if (!updated) {
    await releaseSeat(event._id);
    return registration;
  }
  return updated;
}

export async function cancelOwn(actor: UserDocument, eventId: unknown): Promise<void> {
  if (!isObjectId(eventId)) throw new NotFoundError('Événement introuvable.');
  const updated = await Registration.findOneAndUpdate(
    { user: actor._id, event: eventId, status: 'confirmed' },
    { status: 'cancelled', cancelledAt: new Date() },
  );
  if (!updated) throw new NotFoundError('Vous n’êtes pas inscrit à cet événement.');
  await releaseSeat(updated.event);
}

export async function removeRegistration(id: unknown, actor: UserDocument): Promise<void> {
  const { registration } = await loadAuthorized(id, actor);
  const deleted = await Registration.findOneAndDelete({ _id: registration._id });
  if (deleted?.status === 'confirmed') await releaseSeat(deleted.event);
}

export async function listForUser(userId: unknown): Promise<RegistrationDocument[]> {
  return Registration.find({ user: userId as Types.ObjectId })
    .sort({ registeredAt: -1 })
    .populate({ path: 'event', populate: { path: 'association', select: 'name' } });
}

export async function listForActor(
  actor: UserDocument,
  query: { event?: unknown; status?: unknown; page?: unknown; limit?: unknown },
): Promise<Page<RegistrationDocument>> {
  const conditions: FilterQuery<IRegistration>[] = [];
  if (!isAdmin(actor)) {
    if (actor.role === 'association_manager' && actor.association) {
      const ids = await Event.distinct('_id', { association: actor.association });
      conditions.push({ $or: [{ user: actor._id }, { event: { $in: ids } }] });
    } else {
      conditions.push({ user: actor._id });
    }
  }
  const event = str(query.event);
  if (isObjectId(event)) conditions.push({ event: new Types.ObjectId(event) });
  const status = str(query.status);
  if ((REGISTRATION_STATUSES as readonly string[]).includes(status)) conditions.push({ status: status as RegistrationStatus });

  const { page, limit, skip } = pageParams(query.page, query.limit, 20, 100);
  const filter: FilterQuery<IRegistration> = conditions.length ? { $and: conditions } : {};
  const [items, total] = await Promise.all([
    Registration.find(filter)
      .sort({ registeredAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'firstName lastName email')
      .populate('event', 'title date location'),
    Registration.countDocuments(filter),
  ]);
  return toPage(items, total, page, limit);
}

export async function listForEvent(
  eventId: string,
  actor: UserDocument,
  status?: unknown,
): Promise<{ event: EventDocument; registrations: RegistrationDocument[] }> {
  const event = await getManagedEvent(eventId, actor);
  const filter: FilterQuery<IRegistration> = { event: event._id };
  const wanted = str(status);
  if ((REGISTRATION_STATUSES as readonly string[]).includes(wanted)) filter.status = wanted as RegistrationStatus;
  const registrations = await Registration.find(filter).sort({ registeredAt: 1 }).populate('user', 'firstName lastName email');
  return { event, registrations };
}
