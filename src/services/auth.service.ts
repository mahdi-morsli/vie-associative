import { User, UserDocument } from '../models/User';
import { UnauthorizedError } from '../utils/errors';
import { mapSaveError } from '../utils/mongo';
import { hashPassword, verifyAgainstDummy } from '../utils/password';
import { FieldErrors, isEmail, passwordProblem, str } from '../utils/validation';

export async function registerStudent(body: Record<string, unknown>): Promise<UserDocument> {
  const errors = new FieldErrors();
  const firstName = str(body.firstName);
  const lastName = str(body.lastName);
  const email = str(body.email).toLowerCase();
  const password = body.password;

  if (!firstName || firstName.length > 60) errors.add('firstName', 'Le prénom est obligatoire (60 caractères maximum).');
  if (!lastName || lastName.length > 60) errors.add('lastName', 'Le nom est obligatoire (60 caractères maximum).');
  if (!isEmail(email)) errors.add('email', 'Adresse email invalide.');
  const problem = passwordProblem(password);
  if (problem) errors.add('password', problem);
  if (body.passwordConfirm !== undefined && body.passwordConfirm !== password) {
    errors.add('passwordConfirm', 'Les deux mots de passe ne correspondent pas.');
  }
  errors.throwIfAny();

  try {
    return await User.create({
      firstName,
      lastName,
      email,
      passwordHash: await hashPassword(password as string),
      role: 'student',
    });
  } catch (err) {
    throw mapSaveError(err, { email: 'Un compte existe déjà avec cette adresse email.' });
  }
}

export async function authenticate(emailInput: unknown, password: unknown): Promise<UserDocument> {
  const email = str(emailInput).toLowerCase();
  const candidate = typeof password === 'string' ? password : '';
  const user = email ? await User.findOne({ email }).select('+passwordHash') : null;

  if (!user) {
    await verifyAgainstDummy(candidate);
    throw new UnauthorizedError('Email ou mot de passe incorrect.');
  }
  if (!(await user.comparePassword(candidate))) {
    throw new UnauthorizedError('Email ou mot de passe incorrect.');
  }
  return user;
}
