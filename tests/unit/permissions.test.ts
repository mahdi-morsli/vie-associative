import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ForbiddenError } from '../../src/utils/errors';
import { assertAdmin, assertCanManageAssociation, canManageAssociation, isAdmin, isStaff } from '../../src/utils/permissions';

const admin = { role: 'admin' as const };
const manager = { role: 'association_manager' as const, association: '64b7f0c2a1d3e4f5a6b7c8d9' };
const orphanManager = { role: 'association_manager' as const, association: null };
const student = { role: 'student' as const };

describe('droits par rôle', () => {
  it("l'administrateur gère toutes les associations", () => {
    assert.equal(canManageAssociation(admin, '64b7f0c2a1d3e4f5a6b7c8aa'), true);
  });

  it('le responsable ne gère que son association', () => {
    assert.equal(canManageAssociation(manager, '64b7f0c2a1d3e4f5a6b7c8d9'), true);
    assert.equal(canManageAssociation(manager, '64b7f0c2a1d3e4f5a6b7c8aa'), false);
  });

  it('compare aussi une association déjà peuplée (document avec _id)', () => {
    assert.equal(canManageAssociation(manager, { _id: '64b7f0c2a1d3e4f5a6b7c8d9', name: 'BDE' }), true);
  });

  it("refuse l'étudiant, le responsable sans association et l'absence d'acteur", () => {
    assert.equal(canManageAssociation(student, manager.association), false);
    assert.equal(canManageAssociation(orphanManager, manager.association), false);
    assert.equal(canManageAssociation(null, manager.association), false);
    assert.equal(canManageAssociation(admin, null), false);
  });

  it('expose les prédicats de rôle', () => {
    assert.equal(isAdmin(admin), true);
    assert.equal(isAdmin(manager), false);
    assert.equal(isStaff(manager), true);
    assert.equal(isStaff(student), false);
  });

  it('lève ForbiddenError quand le droit manque', () => {
    assert.throws(() => assertAdmin(manager), ForbiddenError);
    assert.throws(() => assertCanManageAssociation(student, manager.association), ForbiddenError);
    assert.doesNotThrow(() => assertCanManageAssociation(manager, manager.association));
  });
});
