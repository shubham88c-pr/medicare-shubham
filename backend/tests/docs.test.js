'use strict';
// Keeps docs/api-spec.js honest: the documented endpoints must be exactly the real ones,
// and the documented role rules must be what the running API actually enforces.
const request = require('supertest');
const app = require('../src/app');
const apiRoutes = require('../src/routes');
const { sections } = require('../../docs/api-spec');
const { loginAs } = require('./helpers');

const endpoints = sections.flatMap((s) => s.endpoints);
const ALL_ROLES = ['PATIENT', 'DOCTOR', 'PHARMACIST', 'ADMIN'];
const allowedRoles = (e) => (e.roles === 'ANY' ? ALL_ROLES : e.roles === 'PUBLIC' ? ALL_ROLES : e.roles);

describe('API documentation', () => {
  test('lists exactly the routes the app registers', () => {
    const documented = endpoints.map((e) => `${e.method} /api/v1${e.path}`).sort();
    expect(documented).toEqual(apiRoutes.listRoutes());
  });

  test('every endpoint has a summary and a response description', () => {
    for (const e of endpoints) {
      expect(e.summary).toBeTruthy();
      expect(e.response).toBeTruthy();
    }
  });

  test('example request bodies are real JSON objects', () => {
    for (const e of endpoints.filter((x) => x.body)) expect(typeof e.body).toBe('object');
  });
});

describe('documented role rules match the running API', () => {
  const tokens = {};
  beforeAll(async () => {
    for (const r of ALL_ROLES) tokens[r] = await loginAs(app, r);
  });

  // ids that do not exist, so allowed roles get 400/404 and nothing is ever changed
  const urlFor = (e) => `/api/v1${e.path}`.replace(':type', 'patients').replace(':id', '999999');
  const protectedEndpoints = endpoints.filter((e) => e.roles !== 'PUBLIC');

  test.each(protectedEndpoints.map((e) => [`${e.method} ${e.path}`, e]))('%s', async (_name, e) => {
    const send = (token) => {
      let r = request(app)[e.method.toLowerCase()](urlFor(e));
      if (token) r = r.set('Authorization', `Bearer ${token}`);
      return ['POST', 'PUT', 'PATCH'].includes(e.method) ? r.send({}) : r;
    };

    expect((await send(null)).status).toBe(401);
    for (const role of ALL_ROLES) {
      const res = await send(tokens[role]);
      if (allowedRoles(e).includes(role)) {
        expect([role, res.status]).not.toEqual([role, 401]);
        expect([role, res.status]).not.toEqual([role, 403]);
      } else {
        expect([role, res.status]).toEqual([role, 403]);
      }
    }
  });

  test('public endpoints really are public', async () => {
    for (const path of ['/api/v1/health', '/api/v1/meta']) expect((await request(app).get(path)).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/login').send({})).status).toBe(400);
    expect((await request(app).post('/api/v1/auth/register').send({})).status).toBe(400);
  });
});
