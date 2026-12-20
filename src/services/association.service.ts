import { Association, AssociationDocument } from '../models/Association';
import { Event } from '../models/Event';
import { User } from '../models/User';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors';
import { mapSaveError } from '../utils/mongo';
import { Actor, assertAdmin, assertCanManageAssociation, canManageAssociation, isAdmin } from '../utils/permissions';
import { FieldErrors, escapeRegex, isEmail, isHttpUrl, isObjectId, str, toBool } from '../utils/validation';

export interface AssociationInput {
  name?: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  logoUrl?: string;
  isActive?: boolean;
}

function mapAssociationError(err: unknown): unknown {
  const mapped = mapSaveError(err, { nameKey: 'Une association porte déjà ce nom.' });
  if (mapped instanceof ValidationError && mapped.fields.nameKey) {
    return new ValidationError({ name: mapped.fields.nameKey });
  }
  return mapped;
}

export function parseAssociationInput(body: Record<string, unknown>, options: { partial: boolean }): AssociationInput {
  const errors = new FieldErrors();
  const out: AssociationInput = {};
  const has = (key: string) => !options.partial || body[key] !== undefined;

  if (has('name')) {
    const v = str(body.name);
    if (v.length < 2 || v.length > 80) errors.add('name', 'Le nom doit contenir entre 2 et 80 caractères.');
    else out.name = v;
  }
  if (has('description')) {
    const v = str(body.description);
    if (v.length < 1 || v.length > 2000) errors.add('description', 'La description est obligatoire (2000 caractères maximum).');
    else out.description = v;
  }
  if (has('contactEmail')) {
    const v = str(body.contactEmail).toLowerCase();
    if (!isEmail(v)) errors.add('contactEmail', 'Adresse email de contact invalide.');
    else out.contactEmail = v;
  }
  if (has('contactPhone')) {
    const v = str(body.contactPhone);
    if (v.length > 30) errors.add('contactPhone', 'Le téléphone ne doit pas dépasser 30 caractères.');
    else out.contactPhone = v;
  }
  if (has('logoUrl')) {
    const v = str(body.logoUrl);
    if (v && !isHttpUrl(v)) errors.add('logoUrl', "L'adresse du logo doit commencer par http:// ou https://.");
    else out.logoUrl = v;
  }
  if (body.isActive !== undefined) out.isActive = toBool(body.isActive);

  errors.throwIfAny();
  return out;
}

export async function listPublicAssociations(q?: unknown): Promise<AssociationDocument[]> {
  const filter: Record<string, unknown> = { isActive: true };
  const search = str(q);
  if (search) filter.name = { $regex: escapeRegex(search), $options: 'i' };
  return Association.find(filter).sort({ nameKey: 1 });
}

export async function listManagedAssociations(actor: Actor & { association?: unknown }): Promise<AssociationDocument[]> {
  if (isAdmin(actor)) return Association.find().sort({ nameKey: 1 });
  if (actor.role === 'association_manager' && actor.association) {
    return Association.find({ _id: actor.association });
  }
  return [];
}

export async function getAssociation(id: string, actor?: Actor | null): Promise<AssociationDocument> {
  if (!isObjectId(id)) throw new NotFoundError('Association introuvable.');
  const association = await Association.findById(id);
  if (!association || (!association.isActive && !canManageAssociation(actor, association._id))) {
    throw new NotFoundError('Association introuvable.');
  }
  return association;
}

export async function getManagedAssociation(id: string, actor: Actor): Promise<AssociationDocument> {
  if (!isObjectId(id)) throw new NotFoundError('Association introuvable.');
  const association = await Association.findById(id);
  if (!association) throw new NotFoundError('Association introuvable.');
  assertCanManageAssociation(actor, association._id);
  return association;
}

export async function createAssociation(body: Record<string, unknown>, actor: Actor): Promise<AssociationDocument> {
  assertAdmin(actor);
  const input = parseAssociationInput(body, { partial: false });
  const association = new Association({ ...input, isActive: input.isActive ?? true });
  try {
    return await association.save();
  } catch (err) {
    throw mapAssociationError(err);
  }
}

export async function updateAssociation(id: string, body: Record<string, unknown>, actor: Actor): Promise<AssociationDocument> {
  if (!isObjectId(id)) throw new NotFoundError('Association introuvable.');
  const association = await Association.findById(id);
  if (!association) throw new NotFoundError('Association introuvable.');
  assertCanManageAssociation(actor, association._id);

  const input = parseAssociationInput(body, { partial: true });
  if (!isAdmin(actor)) delete input.isActive;
  association.set(input);
  try {
    return await association.save();
  } catch (err) {
    throw mapAssociationError(err);
  }
}

export async function setAssociationActive(id: string, active: boolean, actor: Actor): Promise<AssociationDocument> {
  assertAdmin(actor);
  if (!isObjectId(id)) throw new NotFoundError('Association introuvable.');
  const association = await Association.findById(id);
  if (!association) throw new NotFoundError('Association introuvable.');
  association.isActive = active;
  return association.save();
}

export async function deleteAssociation(id: string, actor: Actor): Promise<void> {
  assertAdmin(actor);
  if (!isObjectId(id)) throw new NotFoundError('Association introuvable.');
  const association = await Association.findById(id);
  if (!association) throw new NotFoundError('Association introuvable.');

  const [events, managers] = await Promise.all([
    Event.countDocuments({ association: association._id }),
    User.countDocuments({ association: association._id }),
  ]);
  if (events > 0 || managers > 0) {
    throw new ConflictError(
      'Suppression impossible : des événements ou des responsables sont rattachés à cette association. Désactivez-la plutôt.',
    );
  }
  await association.deleteOne();
}
