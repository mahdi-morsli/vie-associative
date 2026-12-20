import type { Request, Response } from 'express';
import { listManagedAssociations } from '../../services/association.service';
import { listUpcomingManaged, managedStats } from '../../services/event.service';

export async function dashboard(req: Request, res: Response): Promise<void> {
  const [stats, upcoming, associations] = await Promise.all([
    managedStats(req.user!),
    listUpcomingManaged(req.user!),
    listManagedAssociations(req.user!),
  ]);
  res.render('admin/dashboard', { title: 'Tableau de bord', section: 'dashboard', stats, upcoming, associations });
}
