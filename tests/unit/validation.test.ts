import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseAssociationInput } from '../../src/services/association.service';
import { parseEventInput } from '../../src/services/event.service';
import { ValidationError } from '../../src/utils/errors';
import { escapeRegex, isEmail, isObjectId, passwordProblem, toBool, toInt } from '../../src/utils/validation';
import { safeNextPath } from '../../src/utils/session';

describe('utilitaires de validation', () => {
  it('refuse les mots de passe faibles', () => {
    assert.ok(passwordProblem('court1'));
    assert.ok(passwordProblem('seulementdeslettres'));
    assert.ok(passwordProblem('12345678'));
    assert.equal(passwordProblem('Passw0rd!'), null);
  });

  it('valide les emails', () => {
    assert.equal(isEmail('alice@ecole.test'), true);
    assert.equal(isEmail('alice@'), false);
    assert.equal(isEmail('a b@c.fr'), false);
  });

  it('reconnaît les identifiants ObjectId de 24 caractères hexadécimaux', () => {
    assert.equal(isObjectId('64b7f0c2a1d3e4f5a6b7c8d9'), true);
    assert.equal(isObjectId('123456789012'), false);
    assert.equal(isObjectId({ $ne: null }), false);
  });

  it('échappe les caractères spéciaux des expressions régulières', () => {
    assert.equal(escapeRegex('a.b*(c)'), 'a\\.b\\*\\(c\\)');
  });

  it('convertit booléens et entiers de formulaire', () => {
    assert.equal(toBool('on'), true);
    assert.equal(toBool(undefined), false);
    assert.equal(toInt('42'), 42);
    assert.ok(Number.isNaN(toInt('4.2')));
    assert.ok(Number.isNaN(toInt({ $gt: 1 })));
  });

  it('empêche les redirections ouvertes', () => {
    assert.equal(safeNextPath('/events/1'), '/events/1');
    assert.equal(safeNextPath('//evil.test'), '/');
    assert.equal(safeNextPath('https://evil.test'), '/');
    assert.equal(safeNextPath(undefined, '/x'), '/x');
  });
});

describe("analyse d'un événement", () => {
  const valid = {
    title: 'Soirée jeux',
    description: 'Une soirée.',
    date: '2030-01-10T20:00',
    location: 'Salle B204',
    capacity: '30',
    category: 'soiree',
  };

  it('accepte une saisie valide et convertit les types', () => {
    const input = parseEventInput(valid, { partial: false });
    assert.equal(input.capacity, 30);
    assert.ok(input.date instanceof Date);
    assert.equal(input.category, 'soiree');
  });

  it('signale chaque champ invalide', () => {
    assert.throws(
      () => parseEventInput({ ...valid, title: 'ab', capacity: '0', category: 'inconnue', date: 'pas une date' }, { partial: false }),
      (err: unknown) => {
        assert.ok(err instanceof ValidationError);
        assert.deepEqual(Object.keys(err.fields).sort(), ['capacity', 'category', 'date', 'title']);
        return true;
      },
    );
  });

  it('en mode partiel, ne vérifie que les champs fournis', () => {
    assert.deepEqual(parseEventInput({ capacity: 10 }, { partial: true }), { capacity: 10 });
  });

  it('ne laisse pas passer un objet à la place d’une chaîne', () => {
    assert.throws(() => parseEventInput({ ...valid, title: { $ne: 'x' } }, { partial: false }), ValidationError);
  });
});

describe("analyse d'une association", () => {
  it('rejette un logo qui n’est pas une URL http(s)', () => {
    assert.throws(
      () => parseAssociationInput({ name: 'Club', description: 'd', contactEmail: 'c@ecole.test', logoUrl: 'javascript:alert(1)' }, { partial: false }),
      ValidationError,
    );
  });
});
