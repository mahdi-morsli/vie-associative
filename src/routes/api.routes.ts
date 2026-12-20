import { Router } from 'express';
import * as auth from '../controllers/api/auth.api';
import * as associations from '../controllers/api/associations.api';
import * as events from '../controllers/api/events.api';
import * as registrations from '../controllers/api/registrations.api';
import * as users from '../controllers/api/users.api';
import { requireAdmin, requireAuth, requireStaff } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';

export const apiRouter = Router();

apiRouter.get('/auth/csrf', auth.csrf);
apiRouter.post('/auth/register', authLimiter, auth.register);
apiRouter.post('/auth/login', authLimiter, auth.login);
apiRouter.post('/auth/logout', auth.logout);
apiRouter.get('/auth/me', requireAuth, auth.me);

apiRouter.get('/users', requireAdmin, users.list);
apiRouter.post('/users', requireAdmin, users.create);
apiRouter.get('/users/:id', requireAuth, users.show);
apiRouter.put('/users/:id', requireAuth, users.update);
apiRouter.patch('/users/:id', requireAuth, users.update);
apiRouter.delete('/users/:id', requireAuth, users.remove);

apiRouter.get('/associations', associations.list);
apiRouter.post('/associations', requireAdmin, associations.create);
apiRouter.get('/associations/:id', associations.show);
apiRouter.get('/associations/:id/events', associations.events);
apiRouter.put('/associations/:id', requireStaff, associations.update);
apiRouter.patch('/associations/:id', requireStaff, associations.update);
apiRouter.delete('/associations/:id', requireAdmin, associations.remove);

apiRouter.get('/events', events.list);
apiRouter.post('/events', requireStaff, events.create);
apiRouter.get('/events/:id', events.show);
apiRouter.put('/events/:id', requireStaff, events.update);
apiRouter.patch('/events/:id', requireStaff, events.update);
apiRouter.delete('/events/:id', requireStaff, events.remove);
apiRouter.get('/events/:id/registrations', requireStaff, events.registrations);

apiRouter.get('/registrations', requireAuth, registrations.list);
apiRouter.post('/registrations', requireAuth, registrations.create);
apiRouter.get('/registrations/:id', requireAuth, registrations.show);
apiRouter.put('/registrations/:id', requireAuth, registrations.update);
apiRouter.patch('/registrations/:id', requireAuth, registrations.update);
apiRouter.delete('/registrations/:id', requireAuth, registrations.remove);
