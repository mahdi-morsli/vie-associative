import session from 'express-session';
import MongoStore from 'connect-mongo';
import { env } from '../config/env';

const WEEK_SECONDS = 7 * 24 * 60 * 60;

export function sessionMiddleware() {
  return session({
    name: 'vie_asso.sid',
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: env.isTest
      ? undefined
      : MongoStore.create({ mongoUrl: env.mongodbUri, collectionName: 'sessions', ttl: WEEK_SECONDS }),
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProduction,
      maxAge: WEEK_SECONDS * 1000,
    },
  });
}
