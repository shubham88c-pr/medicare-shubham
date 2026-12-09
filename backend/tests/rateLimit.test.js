'use strict';
const request = require('supertest');

// tests/setup.js has already loaded the config once (with the high test limit), so load a
// fresh copy of the app, in its own module registry, after lowering the limit to 3.
process.env.AUTH_RATE_LIMIT_MAX = '3';
let app;
let freshDb;
jest.isolateModules(() => {
  app = require('../src/app');
  freshDb = require('../src/config/db');
});
afterAll(() => freshDb.close());

test('successful sign-ins are not counted, so switching roles never locks anyone out', async () => {
  const ok = () => request(app).post('/api/v1/auth/login').send({ email: 'admin@medicare.in', password: 'admin123' });
  const statuses = [];
  for (let i = 0; i < 6; i += 1) statuses.push((await ok()).status); // the limit is 3, six successes are fine
  expect(statuses).toEqual([200, 200, 200, 200, 200, 200]);
});

test('login is rate limited per IP: the 4th FAILED attempt gets 429 in the standard error shape', async () => {
  const attempt = () => request(app).post('/api/v1/auth/login').send({ email: 'brute@force.in', password: 'guess1234' });
  const statuses = [];
  for (let i = 0; i < 4; i += 1) statuses.push((await attempt()).status);
  expect(statuses).toEqual([401, 401, 401, 429]);
  const blocked = await attempt();
  expect(blocked.body).toEqual(
    expect.objectContaining({ status: 429, message: expect.stringMatching(/too many/i), timestamp: expect.any(String) })
  );
});
