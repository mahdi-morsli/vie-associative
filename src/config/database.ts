import mongoose from 'mongoose';
import { Association } from '../models/Association';
import { Event } from '../models/Event';
import { Registration } from '../models/Registration';
import { User } from '../models/User';
import { env } from './env';

export async function connectDatabase(): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  return mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
}

export async function ensureIndexes(): Promise<void> {
  await Promise.all([User.init(), Association.init(), Event.init(), Registration.init()]);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
