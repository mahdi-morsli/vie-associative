import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../src/app';
import { connectDatabase, disconnectDatabase, ensureIndexes } from '../../src/config/database';
import { env } from '../../src/config/env';
import { Association } from '../../src/models/Association';
import { Event } from '../../src/models/Event';
import { Registration } from '../../src/models/Registration';
import { User } from '../../src/models/User';
import mongoose from 'mongoose';
import { hashPassword } from '../../src/utils/password';

const PASSWORD = 'Passw0rd!';

async function serverIsAtomic(): Promise<boolean> {
  const collection = mongoose.connection.collection('atomicity_probe');
  await collection.deleteMany({});
  const { insertedId } = await collection.insertOne({ capacity: 3, registeredCount: 0 });
  const results = await Promise.all(
    Array.from({ length: 8 }, () => collection.findOneAndUpdate({ _id: insertedId, registeredCount: { $lt: 3 } }, { $inc: { registeredCount: 1 } })),
  );
  const final = await collection.findOne({ _id: insertedId });
  await collection.drop();
  return results.filter((r) => r !== null).length === 3 && final?.registeredCount === 3;
}

class Client {
  private cookies = new Map<string, string>();
  csrf = '';

  constructor(private readonly base: string) {}

  async raw(method: string, path: string, init: { json?: unknown; form?: Record<string, string>; csrf?: boolean } = {}): Promise<Response> {
    const headers: Record<string, string> = {};
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (init.csrf !== false && this.csrf) headers['x-csrf-token'] = this.csrf;
    let body: string | undefined;
    if (init.json !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(init.json);
    } else if (init.form) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(init.form).toString();
    }
    const res = await fetch(this.base + path, { method, headers, body, redirect: 'manual' });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const index = pair.indexOf('=');
      this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return res;
  }

  async api(method: string, path: string, json?: unknown): Promise<{ status: number; body: any }> {
    const res = await this.raw(method, path, { json });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  async page(path: string): Promise<{ status: number; html: string; location: string | null }> {
    const res = await this.raw('GET', path);
    return { status: res.status, html: await res.text(), location: res.headers.get('location') };
  }

  async apiLogin(email: string): Promise<void> {
    const csrf = await this.api('GET', '/api/auth/csrf');
    this.csrf = csrf.body.data.csrfToken;
    const login = await this.api('POST', '/api/auth/login', { email, password: PASSWORD });
    assert.equal(login.status, 200, `connexion de ${email}`);
    this.csrf = login.body.meta.csrfToken;
  }

  async webLogin(email: string): Promise<void> {
    const form = await this.page('/login');
    const token = /name="_csrf" value="([a-f0-9]+)"/.exec(form.html)?.[1] ?? '';
    const res = await this.raw('POST', '/login', { form: { _csrf: token, email, password: PASSWORD }, csrf: false });
    assert.equal(res.status, 302, `connexion web de ${email}`);
  }

  async csrfFrom(path: string): Promise<string> {
    const { html } = await this.page(path);
    return /name="_csrf" value="([a-f0-9]+)"/.exec(html)?.[1] ?? '';
  }
}

describe('application (de bout en bout)', () => {
  let server: Server;
  let base = '';
  const f = {} as Record<string, any>;

  const future = (days: number) => new Date(Date.now() + days * 86_400_000);

  before(async () => {
    assert.ok(env.mongodbUri.includes('_test'), 'les tests de bout en bout doivent utiliser une base dédiée (nom contenant _test)');
    await connectDatabase();
    await ensureIndexes();
    await Promise.all([Registration.deleteMany({}), Event.deleteMany({}), User.deleteMany({}), Association.deleteMany({})]);

    const passwordHash = await hashPassword(PASSWORD);
    f.assocA = await Association.create({ name: 'Club A', description: 'Association A', contactEmail: 'a@ecole.test' });
    f.assocB = await Association.create({ name: 'Club B', description: 'Association B', contactEmail: 'b@ecole.test' });
    const users = await User.create([
      { firstName: 'Ada', lastName: 'Admin', email: 'admin@ecole.test', passwordHash, role: 'admin' },
      { firstName: 'Mia', lastName: 'ManagerA', email: 'ma@ecole.test', passwordHash, role: 'association_manager', association: f.assocA._id },
      { firstName: 'Max', lastName: 'ManagerB', email: 'mb@ecole.test', passwordHash, role: 'association_manager', association: f.assocB._id },
      ...[1, 2, 3].map((n) => ({ firstName: `Etu${n}`, lastName: 'Test', email: `s${n}@ecole.test`, passwordHash, role: 'student' as const })),
      ...Array.from({ length: 8 }, (_, n) => ({ firstName: `Course${n}`, lastName: 'Test', email: `race${n}@ecole.test`, passwordHash, role: 'student' as const })),
    ]);
    f.users = users;
    const defaults = { description: 'Description', location: 'Salle 1', category: 'atelier' as const, isPublished: true };
    f.eventA = await Event.create({ ...defaults, title: 'Atelier A', date: future(5), capacity: 2, association: f.assocA._id });
    f.eventB = await Event.create({ ...defaults, title: 'Atelier B', date: future(6), capacity: 5, association: f.assocB._id });
    f.draftA = await Event.create({ ...defaults, title: 'Brouillon A', date: future(7), capacity: 5, association: f.assocA._id, isPublished: false });
    f.pastA = await Event.create({ ...defaults, title: 'Passé A', date: future(-3), capacity: 5, association: f.assocA._id });
    f.raceEvent = await Event.create({ ...defaults, title: 'Course aux places', date: future(8), capacity: 3, association: f.assocB._id });

    server = createApp().listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    f.base = base;
  });

  after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDatabase();
  });

  const client = () => new Client(f.base);

  it('refuse une requête modifiante sans jeton CSRF', async () => {
    const anon = client();
    const res = await anon.raw('POST', '/api/auth/login', { json: { email: 'admin@ecole.test', password: PASSWORD }, csrf: false });
    assert.equal(res.status, 403);
  });

  it('ne connecte pas avec un mauvais mot de passe ni avec une injection d’opérateur', async () => {
    const anon = client();
    const csrf = await anon.api('GET', '/api/auth/csrf');
    anon.csrf = csrf.body.data.csrfToken;
    assert.equal((await anon.api('POST', '/api/auth/login', { email: 'admin@ecole.test', password: 'mauvais1' })).status, 401);
    assert.equal((await anon.api('POST', '/api/auth/login', { email: { $ne: null }, password: PASSWORD })).status, 401);
  });

  it('inscrit un nouvel étudiant et ne renvoie jamais le hash du mot de passe', async () => {
    const anon = client();
    const csrf = await anon.api('GET', '/api/auth/csrf');
    anon.csrf = csrf.body.data.csrfToken;
    const weak = await anon.api('POST', '/api/auth/register', { firstName: 'N', lastName: 'M', email: 'nouveau@ecole.test', password: 'faible' });
    assert.equal(weak.status, 422);
    const ok = await anon.api('POST', '/api/auth/register', { firstName: 'Nina', lastName: 'Moreau', email: 'Nouveau@Ecole.test', password: PASSWORD, role: 'admin' });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.data.role, 'student');
    assert.equal(ok.body.data.email, 'nouveau@ecole.test');
    assert.equal('passwordHash' in ok.body.data, false);
    anon.csrf = ok.body.meta.csrfToken;
    const me = await anon.api('GET', '/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal('passwordHash' in me.body.data, false);
    const duplicate = client();
    const c2 = await duplicate.api('GET', '/api/auth/csrf');
    duplicate.csrf = c2.body.data.csrfToken;
    assert.equal((await duplicate.api('POST', '/api/auth/register', { firstName: 'N', lastName: 'M', email: 'nouveau@ecole.test', password: PASSWORD })).status, 422);
  });

  it('ne montre au public que les événements publiés, à venir et d’associations actives', async () => {
    const anon = client();
    const list = await anon.api('GET', '/api/events');
    const titles = list.body.data.map((e: any) => e.title);
    assert.ok(titles.includes('Atelier A'));
    assert.ok(!titles.includes('Brouillon A'));
    assert.ok(!titles.includes('Passé A'));
    assert.equal((await anon.api('GET', `/api/events/${f.draftA.id}`)).status, 404);
    const search = await anon.api('GET', '/api/events?q=Atelier&category=atelier');
    assert.ok(search.body.data.length >= 2);
    const injected = await anon.api('GET', '/api/events?q[$ne]=x&category[$ne]=y');
    assert.equal(injected.status, 200);
  });

  it('applique doublon et capacité maximale, puis libère la place à l’annulation', async () => {
    const [s1, s2, s3] = [client(), client(), client()];
    await Promise.all([s1.apiLogin('s1@ecole.test'), s2.apiLogin('s2@ecole.test'), s3.apiLogin('s3@ecole.test')]);
    const first = await s1.api('POST', '/api/registrations', { event: f.eventA.id });
    assert.equal(first.status, 201);
    assert.equal((await s1.api('POST', '/api/registrations', { event: f.eventA.id })).status, 409);
    assert.equal((await s2.api('POST', '/api/registrations', { event: f.eventA.id })).status, 201);
    const full = await s3.api('POST', '/api/registrations', { event: f.eventA.id });
    assert.equal(full.status, 409);
    assert.match(full.body.error.message, /complet/i);
    assert.equal((await Event.findById(f.eventA._id))!.registeredCount, 2);

    const cancel = await s1.api('PATCH', `/api/registrations/${first.body.data._id}`, { status: 'cancelled' });
    assert.equal(cancel.status, 200);
    assert.equal((await Event.findById(f.eventA._id))!.registeredCount, 1);
    assert.equal((await s3.api('POST', '/api/registrations', { event: f.eventA.id })).status, 201);
    assert.equal((await s1.api('POST', '/api/registrations', { event: f.eventA.id })).status, 409);
    assert.equal((await Event.findById(f.eventA._id))!.registeredCount, 2);
  });

  it('refuse l’inscription à un événement passé, brouillon, ou d’une association désactivée', async () => {
    const s = client();
    await s.apiLogin('s1@ecole.test');
    assert.equal((await s.api('POST', '/api/registrations', { event: f.pastA.id })).status, 409);
    assert.equal((await s.api('POST', '/api/registrations', { event: f.draftA.id })).status, 404);
    assert.equal((await s.api('POST', '/api/registrations', { event: 'pas-un-id' })).status, 404);
  });

  it('ne dépasse jamais la capacité sous inscriptions simultanées', async (t) => {
    if (!(await serverIsAtomic())) {
      t.skip("le serveur de base de données utilisé n'honore pas l'atomicité des mises à jour conditionnelles (émulateur) : test à exécuter sur MongoDB");
      return;
    }
    const clients = await Promise.all(
      Array.from({ length: 8 }, async (_, n) => {
        const c = client();
        await c.apiLogin(`race${n}@ecole.test`);
        return c;
      }),
    );
    const results = await Promise.all(clients.map((c) => c.api('POST', '/api/registrations', { event: f.raceEvent.id })));
    const created = results.filter((r) => r.status === 201).length;
    assert.equal(created, 3);
    assert.equal(results.filter((r) => r.status === 409).length, 5);
    const stored = await Event.findById(f.raceEvent._id);
    assert.equal(stored!.registeredCount, 3);
    assert.equal(await Registration.countDocuments({ event: f.raceEvent._id, status: 'confirmed' }), 3);
  });

  it('limite chaque rôle à son périmètre', async () => {
    const [student, ma, mb, admin] = [client(), client(), client(), client()];
    await Promise.all([student.apiLogin('s2@ecole.test'), ma.apiLogin('ma@ecole.test'), mb.apiLogin('mb@ecole.test'), admin.apiLogin('admin@ecole.test')]);

    assert.equal((await student.api('GET', '/api/users')).status, 403);
    assert.equal((await admin.api('GET', '/api/users')).status, 200);
    assert.equal((await student.api('POST', '/api/events', { title: 'Hack' })).status, 403);

    const body = { title: 'Nouvel atelier', description: 'D', date: future(10).toISOString(), location: 'B1', capacity: 10, category: 'atelier', isPublished: true };
    const own = await ma.api('POST', '/api/events', { ...body, association: String(f.assocB._id) });
    assert.equal(own.status, 201);
    assert.equal(own.body.data.association, String(f.assocA._id));
    assert.equal((await ma.api('PUT', `/api/events/${f.eventB.id}`, { title: 'Piraté' })).status, 403);
    assert.equal((await ma.api('DELETE', `/api/events/${f.eventB.id}`)).status, 403);
    assert.equal((await ma.api('GET', `/api/events/${f.eventB.id}/registrations`)).status, 403);
    assert.equal((await ma.api('PATCH', `/api/events/${f.eventA.id}`, { title: 'Atelier A (modifié)' })).status, 200);
    assert.equal((await ma.api('GET', `/api/events/${f.eventA.id}/registrations`)).status, 200);
    assert.equal((await ma.api('PATCH', `/api/associations/${f.assocB.id}`, { name: 'Pris' })).status, 403);
    assert.equal((await ma.api('PATCH', `/api/associations/${f.assocA.id}`, { isActive: false, contactPhone: '0102030405' })).status, 200);
    assert.equal((await Association.findById(f.assocA._id))!.isActive, true);
    assert.equal((await ma.api('POST', '/api/associations', { name: 'Nouvelle', description: 'D', contactEmail: 'n@ecole.test' })).status, 403);
    assert.equal((await admin.api('POST', '/api/events', { ...body, association: String(f.assocB._id) })).status, 201);
    assert.equal((await mb.api('GET', '/api/registrations')).status, 200);
  });

  it('refuse de réduire la capacité sous le nombre d’inscrits', async () => {
    const admin = client();
    await admin.apiLogin('admin@ecole.test');
    const res = await admin.api('PATCH', `/api/events/${f.eventA.id}`, { capacity: 1 });
    assert.equal(res.status, 422);
    assert.ok(res.body.error.details.capacity);
  });

  it('empêche un étudiant de lire ou d’annuler l’inscription d’un autre', async () => {
    const [s1, s3] = [client(), client()];
    await Promise.all([s1.apiLogin('s1@ecole.test'), s3.apiLogin('s3@ecole.test')]);
    const mine = await s3.api('GET', '/api/registrations');
    const registration = mine.body.data.find((r: any) => r.event._id === f.eventA.id);
    assert.ok(registration);
    assert.equal((await s1.api('GET', `/api/registrations/${registration._id}`)).status, 404);
    assert.equal((await s1.api('DELETE', `/api/registrations/${registration._id}`)).status, 404);
    assert.equal((await s3.api('PATCH', `/api/registrations/${registration._id}`, { status: 'inconnu' })).status, 400);
  });

  it('protège et sert les pages web (public, redirection, back-office)', async () => {
    const anon = client();
    const home = await anon.page('/events');
    assert.equal(home.status, 200);
    assert.match(home.html, /Atelier A/);
    assert.doesNotMatch(home.html, /Brouillon A/);
    assert.equal((await anon.page('/')).status, 200);
    assert.equal((await anon.page('/associations')).status, 200);
    assert.equal((await anon.page(`/events/${f.eventA.id}`)).status, 200);
    assert.equal((await anon.page('/events/inconnu')).status, 404);
    const guarded = await anon.page('/admin');
    assert.equal(guarded.status, 302);
    assert.equal(guarded.location, '/login?next=%2Fadmin');

    const student = client();
    await student.webLogin('s1@ecole.test');
    assert.equal((await student.page('/admin')).status, 403);
    assert.equal((await student.page('/my-registrations')).status, 200);

    const manager = client();
    await manager.webLogin('ma@ecole.test');
    const events = await manager.page('/admin/events');
    assert.equal(events.status, 200);
    assert.match(events.html, /Atelier A/);
    assert.doesNotMatch(events.html, /Atelier B/);
    assert.equal((await manager.page('/admin/users')).status, 403);
    assert.equal((await manager.page(`/admin/events/${f.eventB.id}/edit`)).status, 403);
    assert.equal((await manager.page(`/admin/events/${f.eventA.id}/registrations`)).status, 200);

    const admin = client();
    await admin.webLogin('admin@ecole.test');
    for (const path of ['/admin', '/admin/events', '/admin/events/new', '/admin/associations', '/admin/associations/new', '/admin/users']) {
      assert.equal((await admin.page(path)).status, 200, path);
    }
    assert.equal((await admin.page(`/admin/associations/${f.assocA.id}/edit`)).status, 200);
    assert.equal((await admin.page(`/admin/events/${f.eventA.id}/edit`)).status, 200);
    assert.equal((await admin.page(`/admin/users/${f.users[3].id}/edit`)).status, 200);
  });

  it('gère inscription et annulation depuis les formulaires web', async () => {
    const s = client();
    await s.webLogin('s2@ecole.test');
    const token = await s.csrfFrom(`/events/${f.eventB.id}`);
    const registered = await s.raw('POST', `/events/${f.eventB.id}/register`, { form: { _csrf: token }, csrf: false });
    assert.equal(registered.status, 302);
    const mine = await s.page('/my-registrations');
    assert.match(mine.html, /Atelier B/);
    const cancelled = await s.raw('POST', `/events/${f.eventB.id}/cancel`, { form: { _csrf: token, next: '/my-registrations' }, csrf: false });
    assert.equal(cancelled.status, 302);
    assert.equal(cancelled.headers.get('location'), '/my-registrations');
    assert.equal((await Event.findById(f.eventB._id))!.registeredCount, 0);
    const forged = await s.raw('POST', `/events/${f.eventB.id}/register`, { form: { _csrf: 'faux' }, csrf: false });
    assert.equal(forged.status, 403);
  });

  it('valide les formulaires du back-office et crée un événement', async () => {
    const m = client();
    await m.webLogin('ma@ecole.test');
    const token = await m.csrfFrom('/admin/events/new');
    const invalid = await m.raw('POST', '/admin/events', { form: { _csrf: token, title: 'ab', description: '', date: 'x', location: '', capacity: '0', category: 'autre' }, csrf: false });
    assert.equal(invalid.status, 422);
    const html = await invalid.text();
    assert.match(html, /field-error/);
    const created = await m.raw('POST', '/admin/events', {
      form: { _csrf: token, title: 'Atelier web', description: 'Intro', date: '2031-03-10T18:30', location: 'B204', capacity: '20', category: 'atelier', isPublished: 'on' },
      csrf: false,
    });
    assert.equal(created.status, 302);
    const stored = await Event.findOne({ title: 'Atelier web' });
    assert.ok(stored);
    assert.equal(String(stored.association), String(f.assocA._id));
    assert.equal(stored.isPublished, true);
    const edit = await m.page(`/admin/events/${stored.id}/edit`);
    assert.match(edit.html, /2031-03-10T18:30/);
  });

  it('masque les événements d’une association désactivée et supprime en cascade', async () => {
    const admin = client();
    await admin.apiLogin('admin@ecole.test');
    const anon = client();
    assert.equal((await admin.api('POST', '/api/events', {
      title: 'Éphémère', description: 'D', date: future(12).toISOString(), location: 'X', capacity: 4, category: 'autre', association: String(f.assocB._id), isPublished: true,
    })).status, 201);
    const temp = await Event.findOne({ title: 'Éphémère' });
    const s = client();
    await s.apiLogin('s3@ecole.test');
    assert.equal((await s.api('POST', '/api/registrations', { event: temp!.id })).status, 201);

    const csrf = await admin.csrfFrom('/admin/associations');
    const toggle = await admin.raw('POST', `/admin/associations/${f.assocB.id}/toggle`, { form: { _csrf: csrf }, csrf: false });
    assert.equal(toggle.status, 302);
    assert.equal((await anon.api('GET', `/api/events/${temp!.id}`)).status, 404);
    assert.equal((await s.api('POST', '/api/registrations', { event: f.eventB.id })).status, 404);
    assert.equal((await admin.api('DELETE', `/api/associations/${f.assocB.id}`)).status, 409);
    await admin.raw('POST', `/admin/associations/${f.assocB.id}/toggle`, { form: { _csrf: csrf }, csrf: false });
    assert.equal((await anon.api('GET', `/api/events/${temp!.id}`)).status, 200);

    assert.equal((await admin.api('DELETE', `/api/events/${temp!.id}`)).status, 204);
    assert.equal(await Registration.countDocuments({ event: temp!._id }), 0);
  });

  it('libère les places d’un utilisateur supprimé et protège le dernier administrateur', async () => {
    const admin = client();
    await admin.apiLogin('admin@ecole.test');
    const before = (await Event.findById(f.eventA._id))!.registeredCount;
    const victim = f.users.find((u: any) => u.email === 's3@ecole.test');
    assert.equal((await admin.api('DELETE', `/api/users/${victim.id}`)).status, 204);
    assert.equal((await Event.findById(f.eventA._id))!.registeredCount, before - 1);
    const adminUser = f.users.find((u: any) => u.email === 'admin@ecole.test');
    assert.equal((await admin.api('DELETE', `/api/users/${adminUser.id}`)).status, 409);
    assert.equal((await admin.api('PATCH', `/api/users/${adminUser.id}`, { role: 'student' })).status, 409);
  });
});
