import bcrypt from 'bcryptjs';
import { env } from '../config/env';

let dummyHash: string | null = null;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.bcryptRounds);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function verifyAgainstDummy(plain: string): Promise<void> {
  dummyHash ??= await bcrypt.hash('mot-de-passe-factice', env.bcryptRounds);
  await bcrypt.compare(plain, dummyHash);
}
