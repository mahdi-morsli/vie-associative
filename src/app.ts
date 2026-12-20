import path from 'node:path';
import express, { Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { csrfProtection } from './middleware/csrf';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { loadUser } from './middleware/auth';
import { viewLocals } from './middleware/locals';
import { sessionMiddleware } from './middleware/session';
import { adminRouter } from './routes/admin.routes';
import { apiRouter } from './routes/api.routes';
import { webRouter } from './routes/web.routes';
import { viewHelpers } from './utils/viewHelpers';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  if (env.isProduction) app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.set('views', path.join(env.rootDir, 'views'));
  Object.assign(app.locals, viewHelpers);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'"],
          'img-src': ["'self'", 'data:', 'https:'],
          'font-src': ["'self'"],
          'form-action': ["'self'"],
          'frame-ancestors': ["'none'"],
          'upgrade-insecure-requests': env.isProduction ? [] : null,
        },
      },
    }),
  );
  if (!env.isTest) app.use(morgan(env.isProduction ? 'combined' : 'dev'));

  app.use(express.static(path.join(env.rootDir, 'public'), { maxAge: env.isProduction ? '7d' : 0 }));
  app.use(express.urlencoded({ extended: false, limit: '50kb' }));
  app.use(express.json({ limit: '50kb' }));

  app.use(sessionMiddleware());
  app.use(viewLocals);
  app.use(loadUser);
  app.use(csrfProtection);

  app.use('/api', apiRouter);
  app.use('/admin', adminRouter);
  app.use('/', webRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
