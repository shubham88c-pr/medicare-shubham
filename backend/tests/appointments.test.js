'use strict';
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/db');
const { nowInClinic, addDays } = require('../src/utils/dates');
const { loginAs, loginWith, PATIENTS, openCalendars, restoreCalendars } = require('./helpers');

const call = (method, path, token) => {
  const r = request(app)[method](`/api/v1${path}`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

let priya; let aarav; let rohan; let admin; let rao;
const tomorrow = () => addDays(nowInClinic().date, 1);
const book = (token, over = {}) =>
  call('post', '/appointments', token).send({ doctorId: 1, date: tomorrow(), time: '09:00', reason: 'jest checkup', ...over });

beforeAll(async () => {
  [priya, aarav, rohan, admin, rao] = await Promise.all([
    loginWith(app, PATIENTS.priya), loginWith(app, PATIENTS.aarav), loginWith(app, PATIENTS.rohan),
    loginAs(app, 'ADMIN'), loginAs(app, 'DOCTOR'),
  ]);
});
beforeEach(() => openCalendars(1, 2));
afterEach(restoreCalendars);

describe('POST /appointments: access', () => {
  test('401 without a token', async () => {
    expect((await call('post', '/appointments').send({})).status).toBe(401);
  });
  test('doctors cannot book (403)', async () => {
    expect((await book(rao)).status).toBe(403);
  });
  test('an admin must say which patient they are booking for', async () => {
    const res = await book(admin);
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('patientId');
  });
});

describe('POST /appointments: booking', () => {
  test('books a slot, snapshots the fee, and ignores any patientId sent by the client', async () => {
    const res = await book(priya, { patientId: 2, patient_id: 2 });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toEqual(expect.objectContaining({
      id: expect.any(Number), status: 'CONFIRMED', fee: 800, time: '09:00', date: tomorrow(), canCancel: true,
    }));
    expect(res.body.appointment.doctor.name).toBe('Dr. Ananya Rao');
    const { rows } = await db.query('SELECT patient_id FROM appointments WHERE id = $1', [res.body.appointment.id]);
    expect(rows[0].patient_id).toBe(1); // Priya, from her token, not 2
  });

  test('a later fee change does not rewrite the booked fee', async () => {
    const res = await book(priya);
    await db.query('UPDATE doctors SET consultation_fee = 999 WHERE id = 1');
    try {
      expect((await call('get', `/appointments/${res.body.appointment.id}`, priya)).body.appointment.fee).toBe(800);
    } finally {
      await db.query('UPDATE doctors SET consultation_fee = 800 WHERE id = 1');
    }
  });

  test('R1: a second patient cannot take the same slot (409), and neither can the same patient again', async () => {
    expect((await book(priya)).status).toBe(201);
    const other = await book(aarav);
    expect(other.status).toBe(409);
    expect(other.body.message).toBe('Slot already booked, please pick another');
    expect((await book(priya)).status).toBe(409);
  });

  test('R1 under a real race: 3 patients click the same slot at once, exactly one wins', async () => {
    const results = await Promise.all([book(priya, { time: '10:00' }), book(aarav, { time: '10:00' }), book(rohan, { time: '10:00' })]);
    const codes = results.map((r) => r.status).sort();
    expect(codes).toEqual([201, 409, 409]);
    const { rows } = await db.query(
      "SELECT COUNT(*) AS n FROM appointments WHERE doctor_id = 1 AND appointment_date = $1 AND slot_time = '10:00' AND status <> 'CANCELLED'", [tomorrow()]);
    expect(rows[0].n).toBe(1);
  });

  test('the database itself refuses a duplicate even if the API check is bypassed', async () => {
    await book(priya);
    await expect(db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, reason, fee)
       VALUES (2, 1, $1, '09:00', 'jest bypass', 800)`, [tomorrow()]))
      .rejects.toMatchObject({ code: '23505', constraint: 'ux_appointments_doctor_slot' });
  });

  test('R3: the same patient cannot hold two appointments at the same time with different doctors', async () => {
    expect((await book(priya)).status).toBe(201);
    const res = await book(priya, { doctorId: 2 });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already have another appointment/);
  });

  test('a cancelled slot can be booked again by someone else', async () => {
    const first = await book(priya);
    expect((await call('patch', `/appointments/${first.body.appointment.id}/cancel`, priya)).status).toBe(200);
    expect((await book(aarav)).status).toBe(201);
  });
});

describe('POST /appointments: validation (R2, R9)', () => {
  test('rejects a time earlier today', async () => {
    await db.query(`UPDATE doctors SET timings = '{"slotMinutes":30,"weekly":{"mon":[["00:00","00:30"]],"tue":[["00:00","00:30"]],"wed":[["00:00","00:30"]],"thu":[["00:00","00:30"]],"fri":[["00:00","00:30"]],"sat":[["00:00","00:30"]],"sun":[["00:00","00:30"]]}}' WHERE id = 1`);
    const res = await book(priya, { date: nowInClinic().date, time: '00:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/already passed/);
  });
  test('rejects yesterday', async () => {
    expect((await book(priya, { date: addDays(nowInClinic().date, -1) })).status).toBe(400);
  });
  test('rejects a time that is not on the slot grid or is outside the doctor timings', async () => {
    expect((await book(priya, { time: '09:15' })).status).toBe(400);
    expect((await book(priya, { time: '13:00' })).status).toBe(400);
    expect((await book(priya, { time: '08:30' })).status).toBe(400);
  });
  test("rejects the doctor's weekly off day", async () => {
    await restoreCalendars(); // back to seeded timings: Rao is off on Sunday
    let date = tomorrow();
    while (new Date(`${date}T00:00:00Z`).getUTCDay() !== 0) date = addDays(date, 1);
    const res = await book(priya, { date, time: '10:00' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/does not see patients/);
  });
  test('rejects dates more than 60 days ahead', async () => {
    expect((await book(priya, { date: addDays(nowInClinic().date, 61) })).status).toBe(400);
  });
  test('rejects malformed input with field-level errors', async () => {
    const res = await call('post', '/appointments', priya).send({ doctorId: 'abc', date: '2026-02-30', time: '25:99', reason: '' });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(['date', 'doctorId', 'reason', 'time']);
  });
  test('rejects an over-long reason', async () => {
    expect((await book(priya, { reason: 'x'.repeat(501) })).status).toBe(400);
  });
  test('R9: a deactivated doctor cannot be booked (404)', async () => {
    await db.query('UPDATE doctors SET is_available = FALSE WHERE id = 1');
    try {
      expect((await book(priya)).status).toBe(404);
    } finally {
      await db.query('UPDATE doctors SET is_available = TRUE WHERE id = 1');
    }
  });
  test('an unknown doctor is 404', async () => {
    expect((await book(priya, { doctorId: 9999 })).status).toBe(404);
  });
});

describe('GET /appointments/mine (R6 scoping)', () => {
  test('returns only the signed-in patient’s own appointments', async () => {
    const res = await call('get', '/appointments/mine?view=all&limit=50', priya);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(5);
    expect(res.body.data.every((a) => a.patient.id === 1)).toBe(true);
    const aaravs = await call('get', '/appointments/mine?view=all&limit=50', aarav);
    expect(aaravs.body.data.every((a) => a.patient.id === 2)).toBe(true);
    const mine = new Set(res.body.data.map((a) => a.id));
    expect(aaravs.body.data.some((a) => mine.has(a.id))).toBe(false);
  });

  test('a patientId query parameter is ignored', async () => {
    const res = await call('get', '/appointments/mine?patientId=2&view=all&limit=50', priya);
    expect(res.status).toBe(200);
    expect(res.body.data.every((a) => a.patient.id === 1)).toBe(true);
  });

  test('upcoming = confirmed and in the future; past = everything else', async () => {
    const now = nowInClinic();
    const up = (await call('get', '/appointments/mine?view=upcoming', priya)).body.data;
    expect(up.length).toBeGreaterThan(0);
    expect(up.every((a) => a.status === 'CONFIRMED' && `${a.date} ${a.time}` >= `${now.date} ${now.time}`)).toBe(true);
    const sorted = [...up].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    expect(up).toEqual(sorted);
    const past = (await call('get', '/appointments/mine?view=past&limit=50', priya)).body.data;
    expect(past.some((a) => a.status === 'COMPLETED')).toBe(true);
    expect(past.every((a) => !up.some((u) => u.id === a.id))).toBe(true);
  });

  test('status filter, search and pagination', async () => {
    const completed = (await call('get', '/appointments/mine?view=all&status=COMPLETED&limit=50', priya)).body.data;
    expect(completed.every((a) => a.status === 'COMPLETED')).toBe(true);
    const found = (await call('get', '/appointments/mine?view=all&q=fever', priya)).body.data;
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((a) => /fever/i.test(a.reason))).toBe(true);
    const p1 = await call('get', '/appointments/mine?view=all&limit=2&page=1', priya);
    expect(p1.body.data).toHaveLength(2);
    expect(p1.body.pagination.total).toBeGreaterThan(2);
  });

  test('% in the search is a plain character, not a wildcard', async () => {
    expect((await call('get', '/appointments/mine?view=all&q=%25', priya)).body.data).toHaveLength(0);
    expect((await call('get', '/appointments/mine?view=all&q=_', priya)).body.data).toHaveLength(0);
  });

  test('completed visits link to their prescription', async () => {
    const all = (await call('get', '/appointments/mine?view=all&limit=50', priya)).body.data;
    expect(all.find((a) => a.id === 5).prescriptionId).toBe(1);
  });

  test('doctors and pharmacists cannot use /mine (403)', async () => {
    expect((await call('get', '/appointments/mine', rao)).status).toBe(403);
    expect((await call('get', '/appointments/mine', admin)).status).toBe(403);
  });

  test('rejects bad query values', async () => {
    expect((await call('get', '/appointments/mine?view=sometime', priya)).status).toBe(400);
    expect((await call('get', '/appointments/mine?limit=999', priya)).status).toBe(400);
  });
});

describe('GET /appointments/:id', () => {
  test('owner, admin and the treating doctor can read it; everyone else gets 404', async () => {
    const a = (await book(priya)).body.appointment;
    expect((await call('get', `/appointments/${a.id}`, priya)).status).toBe(200);
    expect((await call('get', `/appointments/${a.id}`, admin)).status).toBe(200);
    expect((await call('get', `/appointments/${a.id}`, rao)).status).toBe(200);
    expect((await call('get', `/appointments/${a.id}`, aarav)).status).toBe(404); // another patient: looks like it does not exist
    const dermatologist = await loginWith(app, { email: 'dr.khan@medicare.in', password: 'doctor123' });
    expect((await call('get', `/appointments/${a.id}`, dermatologist)).status).toBe(404); // another doctor
  });
  test('bad id is 400, unknown id is 404', async () => {
    expect((await call('get', '/appointments/abc', priya)).status).toBe(400);
    expect((await call('get', '/appointments/999999', priya)).status).toBe(404);
  });
});

describe('PATCH /appointments/:id/cancel', () => {
  test('cancels your own upcoming appointment', async () => {
    const a = (await book(priya)).body.appointment;
    const res = await call('patch', `/appointments/${a.id}/cancel`, priya);
    expect(res.status).toBe(200);
    expect(res.body.appointment).toEqual(expect.objectContaining({ status: 'CANCELLED', canCancel: false }));
  });
  test('R3: cannot cancel a completed appointment, or cancel twice', async () => {
    const completed = await call('patch', '/appointments/5/cancel', priya); // Priya's completed visit in the seed
    expect(completed.status).toBe(400);
    expect(completed.body.message).toMatch(/completed appointment cannot be cancelled/);
    const a = (await book(priya)).body.appointment;
    await call('patch', `/appointments/${a.id}/cancel`, priya);
    expect((await call('patch', `/appointments/${a.id}/cancel`, priya)).status).toBe(400);
  });
  test('cannot cancel an appointment whose time has already passed', async () => {
    const { rows } = await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, reason, fee)
       VALUES (1, 1, $1, '09:00', 'jest old', 800) RETURNING id`, [addDays(nowInClinic().date, -1)]);
    expect((await call('patch', `/appointments/${rows[0].id}/cancel`, priya)).status).toBe(400);
  });
  test('R6: cannot cancel someone else’s appointment (404), admin can cancel any', async () => {
    const a = (await book(priya)).body.appointment;
    expect((await call('patch', `/appointments/${a.id}/cancel`, aarav)).status).toBe(404);
    expect((await call('get', `/appointments/${a.id}`, priya)).body.appointment.status).toBe('CONFIRMED');
    expect((await call('patch', `/appointments/${a.id}/cancel`, admin)).status).toBe(200);
  });
  test('doctors cannot use the cancel endpoint (403)', async () => {
    expect((await call('patch', '/appointments/1/cancel', rao)).status).toBe(403);
  });
});

describe('PATCH /appointments/:id/reschedule', () => {
  const move = (token, id, body) => call('patch', `/appointments/${id}/reschedule`, token).send(body);

  test('moves to a free slot and frees the old one', async () => {
    const a = (await book(priya)).body.appointment;
    const res = await move(priya, a.id, { date: tomorrow(), time: '10:30' });
    expect(res.status).toBe(200);
    expect(res.body.appointment).toEqual(expect.objectContaining({ time: '10:30', status: 'CONFIRMED' }));
    expect((await book(aarav)).status).toBe(201); // 09:00 is free again
  });
  test('409 when the new slot is taken', async () => {
    await book(aarav, { time: '10:30' });
    const a = (await book(priya)).body.appointment;
    const res = await move(priya, a.id, { date: tomorrow(), time: '10:30' });
    expect(res.status).toBe(409);
    expect((await call('get', `/appointments/${a.id}`, priya)).body.appointment.time).toBe('09:00'); // unchanged
  });
  test('409 when it would clash with the patient’s own appointment at another doctor', async () => {
    await book(priya, { doctorId: 2, time: '10:30' });
    const a = (await book(priya)).body.appointment;
    expect((await move(priya, a.id, { date: tomorrow(), time: '10:30' })).status).toBe(409);
  });
  test('400 for the same slot, an invalid slot, a past date', async () => {
    const a = (await book(priya)).body.appointment;
    expect((await move(priya, a.id, { date: tomorrow(), time: '09:00' })).status).toBe(400);
    expect((await move(priya, a.id, { date: tomorrow(), time: '09:10' })).status).toBe(400);
    expect((await move(priya, a.id, { date: addDays(nowInClinic().date, -2), time: '09:00' })).status).toBe(400);
  });
  test('R3: completed and cancelled appointments cannot be rescheduled', async () => {
    expect((await move(priya, 5, { date: tomorrow(), time: '09:00' })).status).toBe(400);
    const a = (await book(priya)).body.appointment;
    await call('patch', `/appointments/${a.id}/cancel`, priya);
    expect((await move(priya, a.id, { date: tomorrow(), time: '10:00' })).status).toBe(400);
  });
  test('R6: not someone else’s appointment', async () => {
    const a = (await book(priya)).body.appointment;
    expect((await move(aarav, a.id, { date: tomorrow(), time: '10:00' })).status).toBe(404);
  });
  test('a deactivated doctor means no reschedule, but the appointment stays visible', async () => {
    const a = (await book(priya)).body.appointment;
    await db.query('UPDATE doctors SET is_available = FALSE WHERE id = 1');
    try {
      const res = await move(priya, a.id, { date: tomorrow(), time: '10:00' });
      expect(res.status).toBe(400);
      const seen = (await call('get', `/appointments/${a.id}`, priya)).body.appointment;
      expect(seen.canReschedule).toBe(false);
      expect(seen.canCancel).toBe(true);
    } finally {
      await db.query('UPDATE doctors SET is_available = TRUE WHERE id = 1');
    }
  });
});

describe('GET /patients/me/dashboard', () => {
  test('returns real numbers scoped to the signed-in patient', async () => {
    const res = await call('get', '/patients/me/dashboard', priya);
    expect(res.status).toBe(200);
    const { kpis } = res.body;
    expect(kpis.labReportsReady).toBe(3); // seeded REPORT_READY bookings for Priya
    expect(kpis.activePrescriptions).toBe(2); // two prescriptions in the last 30 days
    const upcoming = (await call('get', '/appointments/mine?view=upcoming&limit=50', priya)).body.pagination.total;
    expect(kpis.upcomingAppointments).toBe(upcoming);
    expect(res.body.nextAppointment.id).toBe((await call('get', '/appointments/mine?view=upcoming', priya)).body.data[0].id);
    expect(res.body.recentVisits.length).toBeGreaterThan(0);
    expect(res.body.recentVisits.every((a) => a.patient.id === 1)).toBe(true);
    expect(res.body.notifications.items.some((n) => /Order #2/.test(n.message))).toBe(true);
    expect(res.body.notifications.count).toBe(res.body.notifications.items.length);
  });
  test('a new booking changes the dashboard count immediately', async () => {
    const before = (await call('get', '/patients/me/dashboard', priya)).body.kpis.upcomingAppointments;
    await book(priya);
    expect((await call('get', '/patients/me/dashboard', priya)).body.kpis.upcomingAppointments).toBe(before + 1);
  });
  test('another patient sees their own numbers', async () => {
    const res = await call('get', '/patients/me/dashboard', aarav);
    expect(res.body.kpis.labReportsReady).toBe(0);
  });
  test('only patients (403 for others, 401 without token)', async () => {
    expect((await call('get', '/patients/me/dashboard', rao)).status).toBe(403);
    expect((await call('get', '/patients/me/dashboard')).status).toBe(401);
  });
  test('medicine spend counts this month and excludes cancelled orders', async () => {
    const base = (await call('get', '/patients/me/dashboard', aarav)).body.kpis.medicineSpendThisMonth;
    // Aarav's only seeded order is CANCELLED, so it must not count
    expect(base).toBe(0);
    await db.query("INSERT INTO orders (id, patient_id, status, total_amount) VALUES (9001, 2, 'DELIVERED', 250)");
    try {
      expect((await call('get', '/patients/me/dashboard', aarav)).body.kpis.medicineSpendThisMonth).toBe(250);
    } finally {
      await db.query('DELETE FROM orders WHERE id = 9001');
    }
  });
});
