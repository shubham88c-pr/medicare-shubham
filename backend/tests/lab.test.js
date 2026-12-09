'use strict';
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/db');
const { nowInClinic, addDays } = require('../src/utils/dates');
const { loginAs, loginWith, PATIENTS } = require('./helpers');

const call = (method, path, token) => {
  const r = request(app)[method](`/api/v1${path}`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};
const binary = (res, cb) => { res.setEncoding('binary'); let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => cb(null, Buffer.from(d, 'binary'))); };
const download = (path, token) => request(app).get(`/api/v1${path}`).set('Authorization', `Bearer ${token}`).buffer(true).parse(binary);

let priya; let aarav; let rohan; let rao; let khan; let admin; let pharma;
const tomorrow = () => addDays(nowInClinic().date, 1);

beforeAll(async () => {
  [priya, aarav, rohan, rao, khan, admin, pharma] = await Promise.all([
    loginWith(app, PATIENTS.priya), loginWith(app, PATIENTS.aarav), loginWith(app, PATIENTS.rohan),
    loginAs(app, 'DOCTOR'), loginWith(app, { email: 'dr.khan@medicare.in', password: 'doctor123' }), loginAs(app, 'ADMIN'), loginAs(app, 'PHARMACIST'),
  ]);
});
afterEach(async () => {
  await db.query('DELETE FROM lab_bookings WHERE id > 8');
  await db.query("UPDATE lab_bookings SET status = 'BOOKED', report_path = NULL WHERE id = 6");
  await db.query("DELETE FROM reviews WHERE appointment_id IN (2)");
  await db.query("UPDATE appointments SET status = 'CONFIRMED' WHERE id IN (2, 3)");
  await db.query('UPDATE doctors SET rating = COALESCE((SELECT ROUND(AVG(rating), 1) FROM reviews WHERE doctor_id = doctors.id), 0)');
});

describe('GET /lab-tests', () => {
  test('lists the active tests from the database, with search', async () => {
    const res = await call('get', '/lab-tests', priya);
    expect(res.status).toBe(200);
    expect(res.body.data.map((t) => t.name)).toEqual(expect.arrayContaining(['CBC', 'Lipid Profile', 'HbA1c', 'LFT', 'Thyroid Profile', 'Vitamin D']));
    expect(res.body.data[0]).toEqual(expect.objectContaining({ price: expect.any(Number), turnaroundHours: expect.any(Number) }));
    expect((await call('get', '/lab-tests?q=thyroid', priya)).body.data.map((t) => t.name)).toEqual(['Thyroid Profile']);
    expect((await call('get', '/lab-tests')).status).toBe(401);
  });
  test('a price changed in the database shows immediately', async () => {
    await db.query('UPDATE lab_tests SET price = 999 WHERE id = 1');
    try { expect((await call('get', '/lab-tests?q=cbc', priya)).body.data[0].price).toBe(999); }
    finally { await db.query('UPDATE lab_tests SET price = 350 WHERE id = 1'); }
  });
});

describe('booking and ordering', () => {
  const book = (token, over = {}) => call('post', '/lab-bookings', token).send({ labTestId: 1, bookingDate: tomorrow(), ...over });

  test('a patient books a test for themselves (ignoring any patientId sent)', async () => {
    const res = await book(priya, { patientId: 2 });
    expect(res.status).toBe(201);
    expect(res.body.booking).toEqual(expect.objectContaining({ status: 'BOOKED', reportReady: false, orderedBy: null }));
    expect(res.body.booking.patient.name).toBe('Priya Patel');
    expect(res.body.booking.expectedReportDate).toBe(addDays(tomorrow(), 1));
  });
  test('the same test cannot be booked twice for the same day (409)', async () => {
    expect((await book(priya)).status).toBe(201);
    expect((await book(priya)).status).toBe(409);
    expect((await book(priya, { bookingDate: addDays(tomorrow(), 1) })).status).toBe(201);
  });
  test('validation: past date, far future, unknown test, bad body', async () => {
    expect((await book(priya, { bookingDate: addDays(nowInClinic().date, -1) })).status).toBe(400);
    expect((await book(priya, { bookingDate: addDays(nowInClinic().date, 61) })).status).toBe(400);
    expect((await book(priya, { labTestId: 9999 })).status).toBe(404);
    expect((await book(priya, { bookingDate: '2026-02-30' })).status).toBe(400);
    expect((await book(priya, { labTestId: 'abc' })).status).toBe(400);
  });
  test('a doctor orders a test for the patient of their own visit', async () => {
    const res = await book(rao, { appointmentId: 4, labTestId: 2 }); // Sneha's visit
    expect(res.status).toBe(201);
    expect(res.body.booking.patient.name).toBe('Sneha Reddy');
    expect(res.body.booking.orderedBy.name).toBe('Dr. Ananya Rao');
  });
  test('doctor orders need a visit, and it must be their own', async () => {
    expect((await book(rao)).status).toBe(400);
    expect((await book(rao, { appointmentId: 7 })).status).toBe(404); // Dr. Khan's patient
    expect((await book(khan, { appointmentId: 4 })).status).toBe(404);
    expect((await book(rao, { appointmentId: 13 })).status).toBe(404);
  });
  test('cancelled visits cannot get tests; pharmacists and admins cannot book here', async () => {
    const { rows } = await db.query("SELECT id FROM appointments WHERE doctor_id = 2 AND status = 'CANCELLED' LIMIT 1");
    expect((await book(khan, { appointmentId: rows[0].id })).status).toBe(400);
    expect((await book(pharma)).status).toBe(403);
    expect((await book(admin)).status).toBe(403);
    expect((await call('post', '/lab-bookings').send({})).status).toBe(401);
  });
});

describe('GET /lab-bookings (R6 scoping)', () => {
  test('patients see only their own', async () => {
    const mine = (await call('get', '/lab-bookings?limit=50', priya)).body.data;
    expect(mine.map((b) => b.id).sort()).toEqual([1, 2, 3, 4]);
    expect(mine.every((b) => b.patient.id === 1)).toBe(true);
    expect((await call('get', '/lab-bookings?limit=50', aarav)).body.data.map((b) => b.id)).toEqual([5]);
    expect((await call('get', '/lab-bookings?patientId=2&limit=50', priya)).body.data.every((b) => b.patient.id === 1)).toBe(true);
  });
  test('a doctor sees only tests they ordered; admin sees everything', async () => {
    const ids = (await call('get', '/lab-bookings?limit=50', rao)).body.data.map((b) => b.id).sort((a, b) => a - b);
    expect(ids).toEqual([1, 2, 7, 8]);
    expect((await call('get', '/lab-bookings?limit=50', khan)).body.data.map((b) => b.id)).toEqual([5]);
    expect((await call('get', '/lab-bookings?limit=50', admin)).body.pagination.total).toBe(8);
    expect((await call('get', '/lab-bookings', pharma)).status).toBe(403);
  });
  test('status filter, search and pagination', async () => {
    expect((await call('get', '/lab-bookings?status=REPORT_READY&limit=50', admin)).body.data.every((b) => b.status === 'REPORT_READY')).toBe(true);
    expect((await call('get', '/lab-bookings?q=thyroid', admin)).body.data.map((b) => b.id)).toEqual([5]);
    expect((await call('get', '/lab-bookings?q=rohan', admin)).body.data.every((b) => b.patient.name === 'Rohan Mehta')).toBe(true);
    expect((await call('get', '/lab-bookings?limit=3&page=2', admin)).body.data).toHaveLength(3);
    expect((await call('get', '/lab-bookings?status=DONE', admin)).status).toBe(400);
  });
});

describe('PATCH /lab-bookings/:id/status: Booked > Sample Collected > Report Ready', () => {
  const move = (token, id, status) => call('patch', `/lab-bookings/${id}/status`, token).send({ status });

  test('admin moves a booking one step at a time; steps cannot be skipped or repeated', async () => {
    expect((await move(admin, 6, 'REPORT_READY')).status).toBe(400); // cannot skip
    const a = await move(admin, 6, 'SAMPLE_COLLECTED');
    expect(a.status).toBe(200);
    expect(a.body.booking.status).toBe('SAMPLE_COLLECTED');
    expect((await move(admin, 6, 'SAMPLE_COLLECTED')).status).toBe(400); // cannot repeat
    const b = await move(admin, 6, 'REPORT_READY');
    expect(b.body.booking.reportReady).toBe(true);
    expect((await move(admin, 6, 'REPORT_READY')).status).toBe(400);
    expect((await move(admin, 99999, 'SAMPLE_COLLECTED')).status).toBe(404);
    expect((await move(admin, 6, 'BOOKED')).status).toBe(400);
  });
  test('nobody but the admin can change a status', async () => {
    for (const t of [priya, rohan, rao, pharma]) expect((await move(t, 6, 'SAMPLE_COLLECTED')).status).toBe(403);
    expect((await call('get', '/lab-bookings/6', admin)).status).toBe(404);
  });
});

describe('GET /lab-bookings/:id/report', () => {
  const xrefOk = (buf) => {
    const text = buf.toString('latin1');
    const start = Number(/startxref\n(\d+)/.exec(text)[1]);
    const lines = text.slice(start).split('\n').slice(2, 8); // entries for objects 0..5, skipping "xref" and "0 7"
    return lines.slice(1).every((l, i) => text.slice(Number(l.slice(0, 10))).startsWith(`${i + 1} 0 obj`));
  };

  test('the owner downloads a valid PDF for a ready report', async () => {
    const res = await download('/lab-bookings/1/report', priya);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.headers['content-disposition']).toContain('lab-report-1.pdf');
    const pdf = res.body;
    expect(pdf.subarray(0, 8).toString()).toBe('%PDF-1.4');
    expect(pdf.toString('latin1').trim().endsWith('%%EOF')).toBe(true);
    expect(pdf.toString('latin1')).toContain('LAB-1');
    expect(pdf.toString('latin1')).toContain('Priya Patel');
    expect(xrefOk(pdf)).toBe(true);
  });
  test('not ready yet is 409; unknown is 404', async () => {
    expect((await call('get', '/lab-bookings/4/report', priya)).status).toBe(409);
    expect((await call('get', '/lab-bookings/99999/report', priya)).status).toBe(404);
  });
  test('R6: only the patient, the ordering doctor and admin may download', async () => {
    expect((await download('/lab-bookings/1/report', aarav)).status).toBe(404);
    expect((await download('/lab-bookings/1/report', khan)).status).toBe(404);
    expect((await download('/lab-bookings/1/report', rao)).status).toBe(200);
    expect((await download('/lab-bookings/1/report', admin)).status).toBe(200);
    expect((await call('get', '/lab-bookings/1/report', pharma)).status).toBe(403);
    expect((await call('get', '/lab-bookings/1/report')).status).toBe(401);
  });
  test('after the admin finishes a booking the patient can download it', async () => {
    await call('patch', '/lab-bookings/6/status', admin).send({ status: 'SAMPLE_COLLECTED' });
    await call('patch', '/lab-bookings/6/status', admin).send({ status: 'REPORT_READY' });
    expect((await download('/lab-bookings/6/report', rohan)).status).toBe(200);
  });
});

describe('profile and settings', () => {
  let snapshot;
  beforeAll(async () => { snapshot = { users: (await db.query('SELECT id, name, phone FROM users')).rows, doctors: (await db.query('SELECT id, consultation_fee, specialization, timings, qualifications, bio, experience_years FROM doctors')).rows, patients: (await db.query('SELECT * FROM patients')).rows }; });
  afterEach(async () => {
    for (const u of snapshot.users) await db.query('UPDATE users SET name = $1, phone = $2 WHERE id = $3', [u.name, u.phone, u.id]);
    for (const d of snapshot.doctors) await db.query('UPDATE doctors SET consultation_fee=$1, specialization=$2, timings=$3, qualifications=$4, bio=$5, experience_years=$6 WHERE id=$7', [d.consultation_fee, d.specialization, JSON.stringify(d.timings), d.qualifications, d.bio, d.experience_years, d.id]);
    for (const p of snapshot.patients) await db.query('UPDATE patients SET age=$1, gender=$2, blood_group=$3, address=$4, allergies=$5, emergency_contact=$6 WHERE id=$7', [p.age, p.gender, p.blood_group, p.address, p.allergies, p.emergency_contact, p.id]);
  });

  test('everyone can read their own profile; it needs a token', async () => {
    for (const t of [priya, rao, pharma, admin]) expect((await call('get', '/profile', t)).status).toBe(200);
    expect((await call('get', '/profile', priya)).body.user.patient).toEqual(expect.objectContaining({ bloodGroup: expect.any(String) }));
    expect((await call('get', '/profile')).status).toBe(401);
    expect(JSON.stringify((await call('get', '/profile', priya)).body)).not.toMatch(/hash/i);
  });
  test('a patient updates their health details; role, email and status cannot be changed this way', async () => {
    const res = await call('put', '/profile', priya).send({ name: 'Priya P', phone: '9811122233', age: 29, gender: 'FEMALE', bloodGroup: 'B+', allergies: 'Penicillin', address: 'Delhi', emergencyContact: '9822233344', role: 'ADMIN', email: 'x@y.in', isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual(expect.objectContaining({ name: 'Priya P', role: 'PATIENT', email: 'priya@medicare.in', isActive: true }));
    expect(res.body.user.patient).toEqual(expect.objectContaining({ age: 29, bloodGroup: 'B+', allergies: 'Penicillin' }));
  });
  test('validation: phone, age, blood group, gender', async () => {
    for (const bad of [{ phone: '12345' }, { age: 200 }, { bloodGroup: 'Q+' }, { gender: 'ROBOT' }, { name: '' }, { emergencyContact: '1234' }]) {
      expect((await call('put', '/profile', priya).send({ name: 'Priya Patel', ...bad })).status).toBe(400);
    }
  });
  test('a doctor edits their own fee, specialization and timings; patients see the change', async () => {
    const timings = { slotMinutes: 20, weekly: { mon: [['09:00', '12:00']], tue: [['09:00', '12:00']] } };
    const res = await call('put', '/profile', rao).send({ name: 'Dr. Ananya Rao', phone: null, specialization: 'Cardiologist', qualifications: 'MBBS, MD', experienceYears: 15, consultationFee: 900, bio: 'Updated bio', timings });
    expect(res.status).toBe(200);
    expect(res.body.user.doctor).toEqual(expect.objectContaining({ consultationFee: 900, experienceYears: 15 }));
    expect(res.body.appointmentsOutsideNewTimings).toEqual(expect.any(Number));
    const seen = (await call('get', '/doctors/1', priya)).body;
    expect(seen.consultationFee).toBe(900);
    expect(seen.timings.slotMinutes).toBe(20);
    expect(seen.weeklyOffDays).toEqual(['wed', 'thu', 'fri', 'sat', 'sun']);
  });
  test('bad timings are rejected', async () => {
    const base = { name: 'Dr. Ananya Rao', specialization: 'Cardiologist', experienceYears: 15, consultationFee: 800 };
    expect((await call('put', '/profile', rao).send({ ...base, timings: { slotMinutes: 7, weekly: {} } })).status).toBe(400);
    expect((await call('put', '/profile', rao).send({ ...base, timings: { slotMinutes: 30, weekly: { mon: [['12:00', '10:00']] } } })).status).toBe(400);
    expect((await call('put', '/profile', rao).send({ ...base, timings: { slotMinutes: 30, weekly: { funday: [['10:00', '12:00']] } } })).status).toBe(400);
    expect((await call('put', '/profile', rao).send({ ...base, consultationFee: -1 })).status).toBe(400);
  });
  test('a patient cannot change doctor-only fields by sending them', async () => {
    await call('put', '/profile', priya).send({ name: 'Priya Patel', consultationFee: 1, specialization: 'Hacker' });
    expect((await db.query("SELECT COUNT(*) AS n FROM doctors WHERE specialization = 'Hacker'")).rows[0].n).toBe(0);
  });
  test('pharmacists and admins can change name and phone only', async () => {
    const res = await call('put', '/profile', pharma).send({ name: 'Pharmacy Lead', phone: '9000000001' });
    expect(res.body.user).toEqual(expect.objectContaining({ name: 'Pharmacy Lead', phone: '9000000001', role: 'PHARMACIST' }));
    expect((await call('put', '/profile', admin).send({ name: 'A', phone: '' })).status).toBe(400);
  });
});

describe('reviews', () => {
  const review = (token, body) => call('post', '/reviews', token).send(body);
  const complete = (id) => db.query("UPDATE appointments SET status = 'COMPLETED' WHERE id = $1", [id]);

  test('a patient reviews a completed visit once, and the doctor rating follows', async () => {
    await complete(2); // Priya's visit with Dr. Rao
    const mine = (await call('get', '/appointments/mine?view=all&limit=50', priya)).body.data.find((a) => a.id === 2);
    expect(mine.canReview).toBe(true);
    const before = Number((await db.query('SELECT rating FROM doctors WHERE id = 1')).rows[0].rating);
    const res = await review(priya, { appointmentId: 2, rating: 1, comment: 'Long wait' });
    expect(res.status).toBe(201);
    const { rows } = await db.query("SELECT ROUND(AVG(rating), 1) AS avg FROM reviews WHERE doctor_id = 1");
    expect(res.body.review.doctorRating).toBe(Number(rows[0].avg));
    expect(res.body.review.doctorRating).toBeLessThan(before);
    expect((await call('get', '/doctors/1', priya)).body.rating).toBe(res.body.review.doctorRating);
    expect((await review(priya, { appointmentId: 2, rating: 5 })).status).toBe(409);
    expect((await call('get', '/appointments/mine?view=all&limit=50', priya)).body.data.find((a) => a.id === 2)).toEqual(expect.objectContaining({ canReview: false, review: 1 }));
  });
  test('only completed visits, only your own, rating 1 to 5', async () => {
    expect((await review(priya, { appointmentId: 2, rating: 5 })).status).toBe(400); // still confirmed
    await complete(3); // Rohan's visit
    expect((await review(priya, { appointmentId: 3, rating: 5 })).status).toBe(404); // not Priya's
    await complete(2);
    for (const rating of [0, 6, 2.5, 'x']) expect((await review(priya, { appointmentId: 2, rating })).status).toBe(400);
    expect((await review(rao, { appointmentId: 2, rating: 5 })).status).toBe(403);
    expect((await call('post', '/reviews').send({})).status).toBe(401);
  });
  test('already-reviewed seeded visits cannot be reviewed again', async () => {
    expect((await review(priya, { appointmentId: 5, rating: 5 })).status).toBe(409);
  });
});

describe('GET /appointments/stats (doctor dashboard)', () => {
  test('real numbers for the signed-in doctor only', async () => {
    const res = await call('get', '/appointments/stats', rao);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({ todayTotal: 4, todayPending: 3, todayCompleted: 1, rating: expect.any(Number), reviewCount: expect.any(Number) }));
    const other = (await call('get', '/appointments/stats', khan)).body;
    expect(other.todayTotal).not.toBe(4);
    expect((await call('get', '/appointments/stats', priya)).status).toBe(403);
    expect((await call('get', '/appointments/stats')).status).toBe(401);
  });
  test('marking a visit complete changes the numbers', async () => {
    await call('patch', '/appointments/2/status', rao).send({ status: 'COMPLETED' });
    const s = (await call('get', '/appointments/stats', rao)).body;
    expect(s.todayPending).toBe(2);
    expect(s.todayCompleted).toBe(2);
  });
});
