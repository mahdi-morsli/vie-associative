import { Router } from 'express';
import * as auth from '../controllers/web/auth.controller';
import * as pub from '../controllers/web/public.controller';
import { requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';

export const webRouter = Router();

webRouter.get('/', pub.home);
webRouter.get('/events', pub.events);
webRouter.get('/events/:id', pub.eventDetail);
webRouter.get('/associations', pub.associations);
webRouter.get('/associations/:id', pub.associationDetail);

webRouter.get('/login', auth.showLogin);
webRouter.post('/login', authLimiter, auth.login);
webRouter.get('/register', auth.showRegister);
webRouter.post('/register', authLimiter, auth.register);
webRouter.post('/logout', auth.logout);

webRouter.get('/my-registrations', requireAuth, pub.myRegistrations);
webRouter.post('/events/:id/register', requireAuth, pub.registerToEvent);
webRouter.post('/events/:id/cancel', requireAuth, pub.cancelRegistration);
