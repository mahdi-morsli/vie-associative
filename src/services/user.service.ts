import { Association } from '../models/Association';
import { Event } from '../models/Event';
import { Registration } from '../models/Registration';
import { User, UserDocument } from '../models/User';
import { USER_ROLES, UserRole } from '../utils/constants';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../utils/errors';
import { mapSaveError } from '../utils/mongo';
import { Page, pageParams, toPage } from '../utils/pagination';
import { assertAdmin, isAdmin } from '../utils/permissions';
import { hashPassword } from '../utils/password';
import { FieldErrors, escapeRegex, idOf, isEmail, isObjectId, passwordProblem, str } from '../utils/validation';
import { releaseSeat } from './registration.service';

export interface UserInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  role?: UserRole;
  association?: string | null;
}

export function parseUserInput(body: Record<string, unknown>, options: { partial: boolean; allowRole: boolean }): UserInput {
  const errors = new FieldErrors();
  const out: UserInput = {};
  const has = (key: string) => !options.partial || body[key] !== undefined;

  if (has('firstName')) {
    const v = str(body.firstName);
    if (!v || v.length > 60) errors.add('firstName', 'Le prénom est obligatoire (60 caractères maximum).');
    else out.firstName = v;
  }
  if (has('lastName')) {
    const v = str(body.lastName);
    if (!v || v.length > 60) errors.add('lastName', 'Le nom est obligatoire (60 caractères maximum).');
    else out.lastName = v;
  }
  if (has('email')) {
    const v = str(body.email).toLowerCase();
    if (!isEmail(v)) errors.add('email', 'Adresse email invalide.');
    else out.email = v;
  }

  const passwordProvided = body.password !== undefined && body.password !== '';
  if (!options.partial || passwordProvided) {
    const problem = passwordProblem(body.password);
    if (problem) errors.add('password', problem);
    else out.password = body.password as string;
  }

  if (options.allowRole) {
    if (body.role !== undefined && body.role !== '') {
      const v = str(body.role);
      if (!(USER_ROLES as readonly string[]).includes(v)) errors.add('role', 'Rôle invalide.');
      else out.role = v as UserRole;
    }
    if (body.association !== undefined) {
      const v = str(body.association);
      if (v && !isObjectId(v)) errors.add('association', 'Association invalide.');
      else out.association = v || null;
    }
  }

  errors.throwIfAny();
  return out;
}

async function resolveAssociation(role: UserRole, requested: string | null | undefined, current: unknown): Promise<string | null> {
  if (role !== 'association_manager') return null;
  const target = requested !== undefined ? requested : current ? idOf(current) : null;
  if (!target) throw new ValidationError({ association: "Choisissez l'association du responsable." });
  if (!(await Association.exists({ _id: target }))) throw new ValidationError({ association: 'Association introuvable.' });
  return target;
}

async function assertNotLastAdmin(): Promise<void> {
  if ((await User.countDocuments({ role: 'admin' })) <= 1) {
    throw new ConflictError('Opération impossible : il doit rester au moins un administrateur.');
  }
}

async function findUser(id: string): Promise<UserDocument> {
  if (!isObjectId(id)) throw new NotFoundError('Utilisateur introuvable.');
  const user = await User.findById(id);
  if (!user) throw new NotFoundError('Utilisateur introuvable.');
  return user;
}

export async function listUsers(
  actor: UserDocument,
  query: { q?: unknown; role?: unknown; page?: unknown; limit?: unknown },
): Promise<Page<UserDocument>> {
  assertAdmin(actor);
  const filter: Record<string, unknown> = {};
  const q = str(query.q);
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ firstName: rx }, { lastName: rx }, { email: rx }];
  }
  const role = str(query.role);
  if ((USER_ROLES as readonly string[]).includes(role)) filter.role = role;

  const { page, limit, skip } = pageParams(query.page, query.limit, 25, 100);
  const [items, total] = await Promise.all([
    User.find(filter).sort({ lastName: 1, firstName: 1 }).skip(skip).limit(limit).populate('association', 'name'),
    User.countDocuments(filter),
  ]);
  return toPage(items, total, page, limit);
}

export async function getUser(id: string, actor: UserDocument): Promise<UserDocument> {
  const user = await findUser(id);
  if (!isAdmin(actor) && user.id !== actor.id) throw new ForbiddenError();
  return user.populate('association', 'name');
}

export async function createUser(body: Record<string, unknown>, actor: UserDocument): Promise<UserDocument> {
  assertAdmin(actor);
  const input = parseUserInput(body, { partial: false, allowRole: true });
  const role = input.role ?? 'student';
  const association = await resolveAssociation(role, input.association, null);
  try {
    return await User.create({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      passwordHash: await hashPassword(input.password as string),
      role,
      association,
    });
  } catch (err) {
    throw mapSaveError(err, { email: 'Un compte existe déjà avec cette adresse email.' });
  }
}

export async function updateUser(id: string, body: Record<string, unknown>, actor: UserDocument): Promise<UserDocument> {
  const target = await findUser(id);
  const admin = isAdmin(actor);
  if (!admin && target.id !== actor.id) throw new ForbiddenError();

  const input = parseUserInput(body, { partial: true, allowRole: admin });
  if (input.firstName !== undefined) target.firstName = input.firstName;
  if (input.lastName !== undefined) target.lastName = input.lastName;
  if (input.email !== undefined) target.email = input.email;
  if (input.password !== undefined) target.passwordHash = await hashPassword(input.password);

  if (admin) {
    const role = input.role ?? target.role;
    if (target.role === 'admin' && role !== 'admin') await assertNotLastAdmin();
    const association = await resolveAssociation(role, input.association, target.association);
    target.role = role;
    target.set('association', association);
  }

  try {
    return await target.save();
  } catch (err) {
    throw mapSaveError(err, { email: 'Un compte existe déjà avec cette adresse email.' });
  }
}

export async function deleteUser(id: string, actor: UserDocument): Promise<void> {
  const target = await findUser(id);
  if (!isAdmin(actor) && target.id !== actor.id) throw new ForbiddenError();
  if (target.role === 'admin') await assertNotLastAdmin();

  const confirmed = await Registration.find({ user: target._id, status: 'confirmed' }).select('event');
  for (const registration of confirmed) await releaseSeat(registration.event);
  await Registration.deleteMany({ user: target._id });
  await Event.updateMany({ createdBy: target._id }, { $set: { createdBy: null } });
  await target.deleteOne();
}
