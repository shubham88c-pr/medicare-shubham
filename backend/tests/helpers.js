'use strict';
const request = require('supertest');
const db = require('../src/config/db');

const DEMO = {
  ADMIN: { email: 'admin@medicare.in', password: 'admin123' },
  DOCTOR: { email: 'dr.rao@medicare.in', password: 'doctor123' },
  PATIENT: { email: 'priya@medicare.in', password: 'patient123' },
  PHARMACIST: { email: 'pharma@medicare.in', password: 'pharma123' },
};

const uniqueEmail = () => `jest.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@example.com`;

async function loginAs(app, role) {
  const res = await request(app).post('/api/v1/auth/login').send(DEMO[role]);
  if (res.status !== 200) throw new Error(`login as ${role} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token;
}

/** Remove only the rows created by tests (emails starting with "jest."). Seed data is untouched. */
async function cleanupTestUsers() {
  await db.query("DELETE FROM patients WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'jest.%')");
  await db.query("DELETE FROM users WHERE email LIKE 'jest.%'");
}

// Other seeded patients, for tests that need two different people.
const PATIENTS = {
  priya: { email: 'priya@medicare.in', password: 'patient123' },
  aarav: { email: 'aarav@medicare.in', password: 'patient123' },
  rohan: { email: 'rohan@medicare.in', password: 'patient123' },
};

async function loginWith(app, creds) {
  const res = await request(app).post('/api/v1/auth/login').send(creds);
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
  return res.body.token;
}

// Makes the given doctors work every day 09:00-12:00 so booking tests do not depend on
// which weekday the tests run. restoreCalendars() puts the seeded timings back.
const savedTimings = new Map();
async function openCalendars(...doctorIds) {
  const every = [['09:00', '12:00']];
  const weekly = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, every]));
  for (const id of doctorIds) {
    if (!savedTimings.has(id)) {
      const { rows } = await db.query('SELECT timings FROM doctors WHERE id = $1', [id]);
      savedTimings.set(id, rows[0].timings);
    }
    await db.query('UPDATE doctors SET timings = $1 WHERE id = $2', [JSON.stringify({ slotMinutes: 30, weekly }), id]);
  }
}
async function restoreCalendars() {
  for (const [id, timings] of savedTimings) {
    await db.query('UPDATE doctors SET timings = $1 WHERE id = $2', [JSON.stringify(timings), id]);
  }
  savedTimings.clear();
  await db.query("DELETE FROM appointments WHERE reason LIKE 'jest%'");
}

module.exports = { DEMO, PATIENTS, uniqueEmail, loginAs, loginWith, cleanupTestUsers, openCalendars, restoreCalendars };
