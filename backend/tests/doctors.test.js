'use strict';
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/db');
const { nowInClinic, addDays, weekdayKey } = require('../src/utils/dates');
const { loginAs, DEMO } = require('./helpers');

const get = (path, token) => {
  const r = request(app).get(`/api/v1${path}`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

let patient;
beforeAll(async () => { patient = await loginAs(app, 'PATIENT'); });

// Dr. Rao (id 1) works every day 09:00-12:00 for tests that need a predictable calendar.
const ORIGINAL = {};
async function makeRaoWorkEveryDay() {
  const { rows } = await db.query('SELECT timings FROM doctors WHERE id = 1');
  ORIGINAL.timings = rows[0].timings;
  const every = [['09:00', '12:00']];
  const weekly = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, every]));
  await db.query('UPDATE doctors SET timings = $1 WHERE id = 1', [JSON.stringify({ slotMinutes: 30, weekly })]);
}
async function restoreRao() {
  if (ORIGINAL.timings) await db.query('UPDATE doctors SET timings = $1 WHERE id = 1', [JSON.stringify(ORIGINAL.timings)]);
  await db.query("DELETE FROM appointments WHERE reason LIKE 'jest slot%'");
}
afterEach(restoreRao);

describe('access control', () => {
  test('401 without a token', async () => {
    expect((await get('/doctors')).status).toBe(401);
  });
  test.each(['DOCTOR', 'PHARMACIST'])('403 for %s', async (role) => {
    const token = await loginAs(app, role);
    expect((await get('/doctors', token)).status).toBe(403);
    expect((await get('/doctors/1', token)).status).toBe(403);
  });
  test('patient and admin may search', async () => {
    expect((await get('/doctors', patient)).status).toBe(200);
    expect((await get('/doctors', await loginAs(app, 'ADMIN'))).status).toBe(200);
  });
});

describe('GET /doctors search, filter, sort, paginate', () => {
  test('lists the 6 seeded doctors without leaking login details', async () => {
    const res = await get('/doctors', patient);
    expect(res.body.pagination).toEqual({ page: 1, limit: 10, total: 6, totalPages: 1 });
    expect(res.body.data).toHaveLength(6);
    expect(JSON.stringify(res.body)).not.toMatch(/email|password|phone|user_id/i);
  });

  test('paginates', async () => {
    const p1 = await get('/doctors?limit=4&page=1', patient);
    const p2 = await get('/doctors?limit=4&page=2', patient);
    expect(p1.body.data).toHaveLength(4);
    expect(p2.body.data).toHaveLength(2);
    expect(p1.body.pagination.totalPages).toBe(2);
    const ids = [...p1.body.data, ...p2.body.data].map((d) => d.id);
    expect(new Set(ids).size).toBe(6); // no repeats across pages
  });

  test('search by name is case-insensitive and partial, with or without "Dr"', async () => {
    for (const q of ['rao', 'RAO', 'ananya', 'dr rao', 'Dr. Rao']) {
      const res = await get(`/doctors?q=${encodeURIComponent(q)}`, patient);
      expect(res.body.data.map((d) => d.name)).toEqual(['Dr. Ananya Rao']);
    }
  });

  test('search by specialization', async () => {
    const res = await get('/doctors?q=cardio', patient);
    expect(res.body.data.map((d) => d.specialization)).toEqual(['Cardiologist']);
  });

  test('search by symptom: "fever" finds the General Physician', async () => {
    const res = await get('/doctors?q=fever', patient);
    expect(res.body.data.map((d) => d.specialization)).toEqual(['General Physician']);
  });

  test('a partial symptom such as "chest" finds the Cardiologist', async () => {
    const res = await get('/doctors?q=chest', patient);
    expect(res.body.data.map((d) => d.specialization)).toEqual(['Cardiologist']);
  });

  test('% and _ in the search are plain characters, not wildcards', async () => {
    expect((await get('/doctors?q=%25', patient)).body.data).toHaveLength(0);
    expect((await get('/doctors?q=_', patient)).body.data).toHaveLength(0);
  });

  test('a SQL-injection style search is harmless', async () => {
    const res = await get(`/doctors?q=${encodeURIComponent("'; DROP TABLE doctors; --")}`, patient);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
    expect((await get('/doctors', patient)).body.data).toHaveLength(6);
  });

  test('filters: specialization, fee range, rating, experience', async () => {
    expect((await get('/doctors?specialization=Pediatrician', patient)).body.data).toHaveLength(1);
    const fees = (await get('/doctors?minFee=600&maxFee=800', patient)).body.data.map((d) => d.consultationFee);
    expect(fees.length).toBeGreaterThan(0);
    expect(fees.every((f) => f >= 600 && f <= 800)).toBe(true);
    const exp = (await get('/doctors?minExperience=12', patient)).body.data;
    expect(exp.every((d) => d.experienceYears >= 12)).toBe(true);
    const rated = (await get('/doctors?minRating=4.5', patient)).body.data;
    expect(rated.every((d) => d.rating >= 4.5)).toBe(true);
  });

  test('sorting: fee low to high, fee high to low, experience, rating', async () => {
    const col = async (sort, key) => (await get(`/doctors?sort=${sort}`, patient)).body.data.map((d) => d[key]);
    const asc = await col('fee_asc', 'consultationFee');
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const desc = await col('fee_desc', 'consultationFee');
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
    const exp = await col('experience', 'experienceYears');
    expect(exp).toEqual([...exp].sort((a, b) => b - a));
    const rating = await col('rating', 'rating');
    expect(rating).toEqual([...rating].sort((a, b) => b - a));
  });

  test('each card carries a next available slot', async () => {
    const res = await get('/doctors', patient);
    for (const d of res.body.data) {
      expect(d.nextAvailable).toEqual({ date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), time: expect.stringMatching(/^\d{2}:\d{2}$/) });
    }
  });

  test.each([
    ['page=0'], ['limit=0'], ['limit=500'], ['minFee=-1'], ['minRating=9'], ['sort=hacked'],
    ['minFee=900&maxFee=100'], ['availability=nextyear'],
  ])('rejects bad query %s with 400', async (qs) => {
    const res = await get(`/doctors?${qs}`, patient);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(expect.objectContaining({ status: 400, message: expect.any(String), timestamp: expect.any(String) }));
  });

  test('availability=tomorrow keeps a doctor with free slots and drops one whose day is full', async () => {
    await makeRaoWorkEveryDay();
    const tomorrow = addDays(nowInClinic().date, 1);
    let res = await get('/doctors?availability=tomorrow', patient);
    expect(res.body.data.map((d) => d.name)).toContain('Dr. Ananya Rao');

    // fill all 6 of Rao's slots tomorrow (09:00 .. 11:30)
    for (const t of ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30']) {
      await db.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, reason, fee)
         VALUES (1, 1, $1, $2, 'jest slot fill', 800)`, [tomorrow, t]);
    }
    res = await get('/doctors?availability=tomorrow', patient);
    expect(res.body.data.map((d) => d.name)).not.toContain('Dr. Ananya Rao');
    expect(res.body.pagination.total).toBe(res.body.data.length);
  });

  test('R9: a deactivated doctor disappears from search and cannot be opened or booked', async () => {
    await db.query('UPDATE doctors SET is_available = FALSE WHERE id = 6');
    try {
      expect((await get('/doctors', patient)).body.data.map((d) => d.id)).not.toContain(6);
      expect((await get('/doctors?q=neuro', patient)).body.data).toHaveLength(0);
      expect((await get('/doctors/6', patient)).status).toBe(404);
      expect((await get(`/doctors/6/slots?date=${addDays(nowInClinic().date, 1)}`, patient)).status).toBe(404);
    } finally {
      await db.query('UPDATE doctors SET is_available = TRUE WHERE id = 6');
    }
  });

  test('R9: a deactivated doctor ACCOUNT also disappears', async () => {
    await db.query("UPDATE users SET is_active = FALSE WHERE email = 'dr.das@medicare.in'");
    try {
      expect((await get('/doctors/6', patient)).status).toBe(404);
    } finally {
      await db.query("UPDATE users SET is_active = TRUE WHERE email = 'dr.das@medicare.in'");
    }
  });
});

describe('GET /doctors/specializations', () => {
  test('comes from the database', async () => {
    const res = await get('/doctors/specializations', patient);
    expect(res.body.data.map((s) => s.name)).toEqual(
      ['Cardiologist', 'Dermatologist', 'General Physician', 'Neurologist', 'Orthopedic', 'Pediatrician']);
  });
});

describe('GET /doctors/:id', () => {
  test('returns the profile with timings, weekly off, reviews and next slot', async () => {
    const res = await get('/doctors/1', patient);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({
      id: 1, name: 'Dr. Ananya Rao', specialization: 'Cardiologist', consultationFee: 800, maxAdvanceDays: 60,
    }));
    expect(res.body.timings.slotMinutes).toBe(30);
    expect(res.body.weeklyOffDays).toContain('sun');
    expect(res.body.reviews.length).toBeGreaterThanOrEqual(2);
    expect(res.body.reviews.length).toBeLessThanOrEqual(5);
    expect(res.body.reviews[0]).toEqual(expect.objectContaining({ rating: expect.any(Number), patientName: expect.any(String) }));
    expect(res.body.nextAvailable).not.toBeNull();
  });

  test('a fee changed in the database shows up immediately (no hard-coded data)', async () => {
    await db.query('UPDATE doctors SET consultation_fee = 1234 WHERE id = 1');
    try {
      expect((await get('/doctors/1', patient)).body.consultationFee).toBe(1234);
    } finally {
      await db.query('UPDATE doctors SET consultation_fee = 800 WHERE id = 1');
    }
  });

  test('404 for an unknown doctor, 400 for a malformed id', async () => {
    expect((await get('/doctors/9999', patient)).status).toBe(404);
    expect((await get('/doctors/abc', patient)).status).toBe(400);
    expect((await get('/doctors/-1', patient)).status).toBe(400);
  });
});

describe('GET /doctors/:id/slots', () => {
  test('shows booked slots as BOOKED and the rest as AVAILABLE', async () => {
    await makeRaoWorkEveryDay();
    const date = addDays(nowInClinic().date, 2);
    await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, reason, fee)
       VALUES (2, 1, $1, '10:00', 'jest slot', 800)`, [date]);
    // a CANCELLED appointment must free its slot again
    await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, reason, status, fee)
       VALUES (3, 1, $1, '10:30', 'jest slot cancelled', 'CANCELLED', 800)`, [date]);

    const res = await get(`/doctors/1/slots?date=${date}`, patient);
    expect(res.status).toBe(200);
    expect(res.body.dayOff).toBe(false);
    const status = Object.fromEntries(res.body.slots.map((s) => [s.time, s.status]));
    expect(status['09:30']).toBe('AVAILABLE');
    expect(status['10:00']).toBe('BOOKED');
    expect(status['10:30']).toBe('AVAILABLE');
    expect(res.body.slots).toHaveLength(6);
  });

  test('a weekly-off day returns no slots and says so', async () => {
    let date = addDays(nowInClinic().date, 1);
    while (weekdayKey(date) !== 'sun') date = addDays(date, 1);
    const res = await get(`/doctors/1/slots?date=${date}`, patient);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({ dayOff: true, slots: [] }));
  });

  test('rejects past dates, far-future dates and malformed dates with 400', async () => {
    const today = nowInClinic().date;
    expect((await get(`/doctors/1/slots?date=${addDays(today, -1)}`, patient)).status).toBe(400);
    expect((await get(`/doctors/1/slots?date=${addDays(today, 61)}`, patient)).status).toBe(400);
    expect((await get('/doctors/1/slots?date=2026-02-30', patient)).status).toBe(400);
    expect((await get('/doctors/1/slots', patient)).status).toBe(400);
    expect((await get('/doctors/1/slots?date=tomorrow', patient)).status).toBe(400);
  });

  test('slots earlier today are marked PAST', async () => {
    await makeRaoWorkEveryDay();
    await db.query(`UPDATE doctors SET timings = '{"slotMinutes":30,"weekly":{"mon":[["00:00","00:30"]],"tue":[["00:00","00:30"]],"wed":[["00:00","00:30"]],"thu":[["00:00","00:30"]],"fri":[["00:00","00:30"]],"sat":[["00:00","00:30"]],"sun":[["00:00","00:30"]]}}' WHERE id = 1`);
    const res = await get(`/doctors/1/slots?date=${nowInClinic().date}`, patient);
    expect(res.body.slots).toEqual([{ time: '00:00', status: 'PAST' }]); // 00:00 is never in the future today
  });
});

describe('GET /doctors/:id/availability', () => {
  test('summarises each day for the calendar', async () => {
    const res = await get('/doctors/1/availability?days=14', patient);
    expect(res.status).toBe(200);
    expect(res.body.days).toHaveLength(14);
    expect(res.body.days[0].date).toBe(nowInClinic().date);
    const sunday = res.body.days.find((d) => weekdayKey(d.date) === 'sun');
    expect(sunday).toEqual(expect.objectContaining({ working: false, freeSlots: 0 }));
    expect(res.body.days.some((d) => d.working && d.freeSlots > 0)).toBe(true);
  });
  test('rejects a bad days value', async () => {
    expect((await get('/doctors/1/availability?days=500', patient)).status).toBe(400);
  });
});

describe('login role card', () => {
  const login = (body) => request(app).post('/api/v1/auth/login').send(body);
  test('right role -> 200', async () => {
    expect((await login({ ...DEMO.DOCTOR, role: 'DOCTOR' })).status).toBe(200);
  });
  test('wrong role card -> 403 (only after the password is verified)', async () => {
    const res = await login({ ...DEMO.DOCTOR, role: 'ADMIN' });
    expect(res.status).toBe(403);
    expect((await login({ email: DEMO.DOCTOR.email, password: 'wrong-pass1', role: 'ADMIN' })).status).toBe(401);
  });
  test('an unknown role value is rejected', async () => {
    expect((await login({ ...DEMO.DOCTOR, role: 'SUPERUSER' })).status).toBe(400);
  });
});
