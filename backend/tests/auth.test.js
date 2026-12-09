'use strict';
const request = require('supertest');
const jwt = require('jsonwebtoken');
const express = require('express');
const app = require('../src/app');
const db = require('../src/config/db');
const env = require('../src/config/env');
const { authenticate, requireRole } = require('../src/middleware/auth');
const { errorHandler } = require('../src/middleware/errorHandler');
const { DEMO, uniqueEmail, loginAs } = require('./helpers');

const api = (method, path) => request(app)[method](`/api/v1${path}`);
const validBody = (over = {}) => ({
  name: 'Jest Patient', email: uniqueEmail(), phone: '9876543210', password: 'secret123', ...over,
});

describe('POST /auth/register', () => {
  test('creates a PATIENT, returns a token, and never returns the password hash', async () => {
    const body = validBody();
    const res = await api('post', '/auth/register').send(body);
    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ id: expect.any(Number), name: 'Jest Patient', email: body.email, phone: '9876543210', role: 'PATIENT' });
    expect(res.body.token).toEqual(expect.any(String));
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    // the password is stored as a bcrypt hash, and a patient profile row exists
    const { rows } = await db.query(
      'SELECT u.password_hash, p.id AS patient_id FROM users u JOIN patients p ON p.user_id = u.id WHERE u.email = $1', [body.email]);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$10\$/);
    expect(rows[0].password_hash).not.toContain('secret123');
    expect(rows[0].patient_id).toEqual(expect.any(Number));
  });

  test('ignores a client-supplied role (no privilege escalation via registration)', async () => {
    const res = await api('post', '/auth/register').send(validBody({ role: 'ADMIN' }));
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('PATIENT');
  });

  test('normalises email to lowercase and rejects a duplicate (any case) with 409', async () => {
    const body = validBody({ email: `Jest.Case.${Date.now()}@Example.com` });
    expect((await api('post', '/auth/register').send(body)).status).toBe(201);
    const dup = await api('post', '/auth/register').send({ ...body, email: body.email.toUpperCase() });
    expect(dup.status).toBe(409);
    expect(dup.body.message).toMatch(/already exists/i);
  });

  test('two simultaneous registrations of one email: exactly one wins, the other gets 409 (not 500)', async () => {
    const body = validBody();
    const results = await Promise.all([
      api('post', '/auth/register').send(body),
      api('post', '/auth/register').send(body),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  test.each([
    ['short password', { password: 'a1' }, 'password'],
    ['password without a number', { password: 'onlyletters' }, 'password'],
    ['password without a letter', { password: '123456789' }, 'password'],
    ['password over 72 chars', { password: 'a1'.repeat(40) }, 'password'],
    ['bad email', { email: 'not-an-email' }, 'email'],
    ['phone too short', { phone: '12345' }, 'phone'],
    ['phone starting with 5', { phone: '5876543210' }, 'phone'],
    ['phone with letters', { phone: '98765abcde' }, 'phone'],
    ['name too short', { name: 'A' }, 'name'],
  ])('rejects %s with 400 and a field error', async (_label, override, field) => {
    const res = await api('post', '/auth/register').send(validBody(override));
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toContain(field);
  });

  test('missing fields -> 400', async () => {
    const res = await api('post', '/auth/register').send({});
    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(4);
  });
});

describe('POST /auth/login', () => {
  test.each(Object.keys(DEMO))('seeded %s account can log in and gets the right role', async (role) => {
    const res = await api('post', '/auth/login').send(DEMO[role]);
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe(role);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    const payload = jwt.decode(res.body.token);
    expect(payload).toEqual(expect.objectContaining({ email: DEMO[role].email, role, sub: String(res.body.user.id) }));
    expect(payload.exp).toBeGreaterThan(payload.iat); // tokens expire
  });

  test('email is case-insensitive', async () => {
    const res = await api('post', '/auth/login').send({ email: 'ADMIN@MediCare.in', password: 'admin123' });
    expect(res.status).toBe(200);
  });

  test('wrong password and unknown email give the SAME 401 message (no account probing)', async () => {
    const wrong = await api('post', '/auth/login').send({ email: DEMO.ADMIN.email, password: 'wrongpass1' });
    const unknown = await api('post', '/auth/login').send({ email: 'nobody@medicare.in', password: 'wrongpass1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  test('missing password -> 400', async () => {
    expect((await api('post', '/auth/login').send({ email: DEMO.ADMIN.email })).status).toBe(400);
  });

  test('SQL-injection style input is just a wrong password, not a breach or a 500', async () => {
    const res = await api('post', '/auth/login').send({ email: "admin@medicare.in' OR '1'='1", password: "' OR '1'='1" });
    expect([400, 401]).toContain(res.status);
  });

  test('a deactivated account cannot log in (403), and its old token stops working (401)', async () => {
    const body = validBody();
    const reg = await api('post', '/auth/register').send(body);
    const token = reg.body.token;
    expect((await api('get', '/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(200);

    await db.query('UPDATE users SET is_active = FALSE WHERE email = $1', [body.email]);

    const login = await api('post', '/auth/login').send({ email: body.email, password: body.password });
    expect(login.status).toBe(403);
    expect(login.body.message).toMatch(/deactivated/i);
    expect((await api('get', '/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });
});

describe('authentication middleware: 401 cases', () => {
  const me = (header) => {
    const r = api('get', '/auth/me');
    return header === undefined ? r : r.set('Authorization', header);
  };

  test('no token -> 401', async () => expect((await me()).status).toBe(401));
  test('wrong scheme -> 401', async () => expect((await me('Basic abc')).status).toBe(401));
  test('garbage token -> 401', async () => expect((await me('Bearer not.a.jwt')).status).toBe(401));

  test('expired token -> 401 with a clear message', async () => {
    const t = jwt.sign({ email: 'x', role: 'ADMIN' }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: -60, subject: '1' });
    const res = await me(`Bearer ${t}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/expired/i);
  });

  test('token signed with a different secret -> 401', async () => {
    const t = jwt.sign({ email: 'x', role: 'ADMIN' }, 'some-other-secret-that-is-long-enough-123', { subject: '1' });
    expect((await me(`Bearer ${t}`)).status).toBe(401);
  });

  test('unsigned "alg: none" token -> 401', async () => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const t = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1', role: 'ADMIN' })}.`;
    expect((await me(`Bearer ${t}`)).status).toBe(401);
  });

  test('valid signature but the user does not exist -> 401', async () => {
    const t = jwt.sign({ email: 'ghost@x.in', role: 'ADMIN' }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h', subject: '999999' });
    expect((await me(`Bearer ${t}`)).status).toBe(401);
  });

  test('GET /auth/me returns the logged-in user', async () => {
    const token = await loginAs(app, 'PATIENT');
    const res = await me(`Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: expect.any(Number), name: 'Priya Patel', email: 'priya@medicare.in', phone: '9820000001', role: 'PATIENT' });
  });
});

describe('requireRole: 403 cases (using a tiny test-only app)', () => {
  const mini = express();
  mini.get('/admin-only', authenticate, requireRole('ADMIN'), (req, res) => res.json({ ok: true }));
  mini.get('/staff', authenticate, requireRole('DOCTOR', 'PHARMACIST'), (req, res) => res.json({ ok: true }));
  mini.use(errorHandler);

  test('no token -> 401, not 403', async () => {
    expect((await request(mini).get('/admin-only')).status).toBe(401);
  });
  test('wrong role -> 403', async () => {
    const t = await loginAs(app, 'PATIENT');
    expect((await request(mini).get('/admin-only').set('Authorization', `Bearer ${t}`)).status).toBe(403);
  });
  test('right role -> 200', async () => {
    const t = await loginAs(app, 'ADMIN');
    expect((await request(mini).get('/admin-only').set('Authorization', `Bearer ${t}`)).status).toBe(200);
  });
  test('route allowing several roles lets each of them in, and nobody else', async () => {
    const doctor = await loginAs(app, 'DOCTOR');
    const pharmacist = await loginAs(app, 'PHARMACIST');
    const patient = await loginAs(app, 'PATIENT');
    expect((await request(mini).get('/staff').set('Authorization', `Bearer ${doctor}`)).status).toBe(200);
    expect((await request(mini).get('/staff').set('Authorization', `Bearer ${pharmacist}`)).status).toBe(200);
    expect((await request(mini).get('/staff').set('Authorization', `Bearer ${patient}`)).status).toBe(403);
  });
  test('a validly-signed token that CLAIMS role ADMIN is still a patient: the database decides', async () => {
    const { rows } = await db.query("SELECT id FROM users WHERE email = 'priya@medicare.in'");
    const forged = jwt.sign({ email: 'priya@medicare.in', role: 'ADMIN' }, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h', subject: String(rows[0].id) });
    expect((await request(mini).get('/admin-only').set('Authorization', `Bearer ${forged}`)).status).toBe(403);
  });
});

describe('PATCH /auth/password', () => {
  test('requires authentication', async () => {
    expect((await api('patch', '/auth/password').send({ currentPassword: 'a', newPassword: 'b1b1b1' })).status).toBe(401);
  });

  test('wrong current password -> 400 (not 401), weak new password -> 400, same password -> 400', async () => {
    const body = validBody();
    const { token } = (await api('post', '/auth/register').send(body)).body;
    const auth = (r) => r.set('Authorization', `Bearer ${token}`);

    const wrong = await auth(api('patch', '/auth/password')).send({ currentPassword: 'nope12345', newPassword: 'newpass123' });
    expect(wrong.status).toBe(400);
    const weak = await auth(api('patch', '/auth/password')).send({ currentPassword: body.password, newPassword: 'abc' });
    expect(weak.status).toBe(400);
    const same = await auth(api('patch', '/auth/password')).send({ currentPassword: body.password, newPassword: body.password });
    expect(same.status).toBe(400);
  });

 test('changes the password: old one stops working, new one works', async () => {
  const body = validBody();
  const { token } = (await api('post', '/auth/register').send(body)).body;

  const res = await api('patch', '/auth/password')
    .set('Authorization', `Bearer ${token}`)
    .send({
      currentPassword: body.password,
      newPassword: 'brandnew456'
    });

  expect(res.status).toBe(200);

  expect(
    (await api('post', '/auth/login').send({
      email: body.email,
      password: body.password
    })).status
  ).toBe(401);

  expect(
    (await api('post', '/auth/login').send({
      email: body.email,
      password: 'brandnew456'
    })).status
  ).toBe(200);
});
});
