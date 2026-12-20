import mongoose from 'mongoose';
import { ValidationError } from './errors';

export function isDuplicateKeyError(err: unknown): err is { code: number; keyPattern?: Record<string, number> } {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

export function mapSaveError(err: unknown, duplicateMessages: Record<string, string> = {}): unknown {
  if (err instanceof mongoose.Error.ValidationError) {
    const fields: Record<string, string> = {};
    for (const [path, detail] of Object.entries(err.errors)) fields[path] = detail.message;
    return new ValidationError(fields);
  }
  if (isDuplicateKeyError(err)) {
    const field = Object.keys(err.keyPattern ?? {})[0] ?? 'value';
    return new ValidationError({ [field]: duplicateMessages[field] ?? 'Cette valeur existe déjà.' });
  }
  return err;
}
