'use strict';
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/db');
const AppError = require('../src/utils/AppError');
const { errorHandler } = require('../src/middleware/errorHandler');

describe('health + wiring', () => {
  test('GET /api/v1/health reaches the database', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('up');
    expect(res.body.databaseName).toMatch(/_test$/); // tests must never touch the dev DB
  });

  test('unknown route returns the standard JSON error shape', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual(
      expect.objectContaining({ status: 404, message: expect.any(String), timestamp: expect.any(String) })
    );
  });

  test('malformed JSON body returns 400, not 500', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/json/i);
  });

  test('security headers are present (helmet)', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('CORS only allows configured origins', async () => {
    const allowed = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const blocked = await request(app).get('/api/v1/health').set('Origin', 'http://evil.example');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('database type parsing', () => {
  test('bigint ids are numbers, DATE is a plain string, NUMERIC is a number', async () => {
    const { rows } = await db.query('SELECT id, appointment_date, slot_time, fee FROM appointments ORDER BY id LIMIT 1');
    expect(typeof rows[0].id).toBe('number');
    expect(rows[0].appointment_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rows[0].slot_time).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    expect(typeof rows[0].fee).toBe('number');
  });

  test('seed data is present in the test database', async () => {
    const { rows } = await db.query("SELECT count(*)::int AS n FROM users WHERE email NOT LIKE 'jest.%'");
    expect(rows[0].n).toBe(13);
  });
});

describe('error handler translates database errors', () => {
  const run = (err) => {
    let out;
    const res = { status(s) { out = { status: s }; return this; }, json(b) { out.body = b; return this; } };
    errorHandler(err, {}, res, () => {});
    return out;
  };

  test('unique violation -> 409', () => {
    expect(run(Object.assign(new Error('dup'), { code: '23505' })).status).toBe(409);
  });
  test('check violation -> 400', () => {
    expect(run(Object.assign(new Error('chk'), { code: '23514' })).status).toBe(400);
  });
  test('AppError keeps its status and message', () => {
    const out = run(AppError.forbidden('nope'));
    expect(out.status).toBe(403);
    expect(out.body.message).toBe('nope');
  });
  test('unknown error -> generic 500 with no internals', () => {
    const out = run(new Error('secret stack detail'));
    expect(out.status).toBe(500);
    expect(JSON.stringify(out.body)).not.toMatch(/secret/);
  });
});

describe('GET /meta', () => {
  test('is public and reports the clinic timezone and date', async () => {
    const res = await request(app).get('/api/v1/meta');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ timezone: expect.any(String), today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), time: expect.stringMatching(/^\d{2}:\d{2}$/) });
  });
});
