import { UserRole } from './constants';
import { ForbiddenError } from './errors';
import { idOf } from './validation';

export interface Actor {
  role: UserRole;
  association?: unknown;
}

export function isAdmin(actor?: Actor | null): boolean {
  return actor?.role === 'admin';
}

export function isStaff(actor?: Actor | null): boolean {
  return actor?.role === 'admin' || actor?.role === 'association_manager';
}

export function canManageAssociation(actor: Actor | null | undefined, associationRef: unknown): boolean {
  if (!actor || associationRef === null || associationRef === undefined) return false;
  if (actor.role === 'admin') return true;
  if (actor.role !== 'association_manager' || !actor.association) return false;
  return idOf(actor.association) === idOf(associationRef);
}

export function assertAdmin(actor?: Actor | null): void {
  if (!isAdmin(actor)) throw new ForbiddenError('Cette action est réservée aux administrateurs.');
}

export function assertCanManageAssociation(actor: Actor | null | undefined, associationRef: unknown): void {
  if (!canManageAssociation(actor, associationRef)) {
    throw new ForbiddenError('Vous ne pouvez gérer que les données de votre propre association.');
  }
}
