import { Router } from 'express';
import * as associations from '../controllers/admin/associations.controller';
import { dashboard } from '../controllers/admin/dashboard.controller';
import * as events from '../controllers/admin/events.controller';
import * as users from '../controllers/admin/users.controller';
import { requireAdmin, requireStaff } from '../middleware/auth';

export const adminRouter = Router();

adminRouter.use(requireStaff);

adminRouter.get('/', dashboard);

adminRouter.get('/associations', associations.index);
adminRouter.get('/associations/new', requireAdmin, associations.newForm);
adminRouter.post('/associations', requireAdmin, associations.create);
adminRouter.get('/associations/:id/edit', associations.editForm);
adminRouter.post('/associations/:id', associations.update);
adminRouter.post('/associations/:id/toggle', requireAdmin, associations.toggleActive);

adminRouter.get('/events', events.index);
adminRouter.get('/events/new', events.newForm);
adminRouter.post('/events', events.create);
adminRouter.get('/events/:id/edit', events.editForm);
adminRouter.post('/events/:id', events.update);
adminRouter.post('/events/:id/delete', events.remove);
adminRouter.post('/events/:id/publish', events.togglePublish);
adminRouter.get('/events/:id/registrations', events.registrations);
adminRouter.post('/events/:id/registrations/:registrationId/cancel', events.cancelRegistration);

adminRouter.get('/users', requireAdmin, users.index);
adminRouter.get('/users/:id/edit', requireAdmin, users.editForm);
adminRouter.post('/users/:id', requireAdmin, users.update);
adminRouter.post('/users/:id/delete', requireAdmin, users.remove);
