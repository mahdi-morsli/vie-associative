import path from 'node:path';
import dotenv from 'dotenv';

process.env.TZ = process.env.TZ ?? 'Europe/Paris';
dotenv.config({ quiet: true });

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';
const sessionSecret = process.env.SESSION_SECRET ?? '';

if (isProduction && (sessionSecret.length < 32 || sessionSecret.startsWith('remplacez-moi'))) {
  throw new Error('SESSION_SECRET doit être défini avec au moins 32 caractères en production.');
}

export const env = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 3000),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/vie_associative',
  sessionSecret: sessionSecret || 'dev-only-secret-do-not-use-in-production',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? (nodeEnv === 'test' ? 4 : 12)),
  rootDir: path.resolve(__dirname, '..', '..'),
};
