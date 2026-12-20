import crypto from 'node:crypto';
import type { Request } from 'express';

export function newCsrfToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function promisify(run: (done: (err?: unknown) => void) => void): Promise<void> {
  return new Promise((resolve, reject) => run((err) => (err ? reject(err) : resolve())));
}

export async function startSession(req: Request, userId: string): Promise<string> {
  await promisify((done) => req.session.regenerate(done));
  req.session.userId = userId;
  req.session.csrfToken = newCsrfToken();
  await promisify((done) => req.session.save(done));
  return req.session.csrfToken;
}

export async function endSession(req: Request): Promise<void> {
  await promisify((done) => req.session.destroy(done));
}

export function safeNextPath(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string') return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}
