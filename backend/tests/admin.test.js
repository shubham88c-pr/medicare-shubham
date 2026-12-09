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
let admin; let priya; let rao; let pharma;
beforeAll(async () => {
  [admin, priya, rao, pharma] = await Promise.all([loginAs(app, 'ADMIN'), loginWith(app, PATIENTS.priya), loginAs(app, 'DOCTOR'), loginAs(app, 'PHARMACIST')]);
});
afterEach(async () => {
  await restoreCalendars();
  // profiles reference users with ON DELETE RESTRICT, so remove them first
  const ids = "(SELECT id FROM users WHERE email LIKE 'jest.%@example.com')";
  await db.query(`DELETE FROM appointments WHERE reason LIKE 'jest%'`);
  await db.query(`DELETE FROM doctors WHERE user_id IN ${ids}`);
  await db.query(`DELETE FROM patients WHERE user_id IN ${ids}`);
  await db.query(`DELETE FROM users WHERE id IN ${ids}`);
  await db.query("UPDATE users SET is_active = TRUE WHERE email = 'dr.nair@medicare.in'");
  await db.query("UPDATE doctors SET is_available = TRUE");
});

describe('access control', () => {
  const paths = ['/admin/dashboard', '/admin/users', '/admin/search?q=ab', '/admin/export/patients'];
  test('401 without a token', async () => {
    for (const p of paths) expect((await call('get', p)).status).toBe(401);
  });
  test('403 for every other role', async () => {
    for (const t of [priya, rao, pharma]) for (const p of paths) expect((await call('get', p, t)).status).toBe(403);
    expect((await call('post', '/admin/doctors', priya).send({})).status).toBe(403);
    expect((await call('patch', '/admin/users/2/status', rao).send({ active: false })).status).toBe(403);
  });
});

describe('GET /admin/dashboard: numbers come from the database', () => {
  test('KPIs match what is in the tables', async () => {
    const res = await call('get', '/admin/dashboard', admin);
    expect(res.status).toBe(200);
    const k = res.body.kpis;
    const one = async (sql) => Number((await db.query(sql)).rows[0].n);
    expect(k.totalPatients).toBe(await one("SELECT COUNT(*) AS n FROM users WHERE role = 'PATIENT' AND is_active"));
    expect(k.doctors).toBe(6);
    expect(k.departments).toBe(6);
    expect(k.todaysAppointments).toBe(await one("SELECT COUNT(*) AS n FROM appointments WHERE appointment_date = CURRENT_DATE AND status <> 'CANCELLED'"));
    expect(k.totalAppointments).toBe(await one("SELECT COUNT(*) AS n FROM appointments WHERE status <> 'CANCELLED'"));
    const consult = await one("SELECT COALESCE(SUM(fee),0) AS n FROM appointments WHERE status = 'COMPLETED'");
    const meds = await one("SELECT COALESCE(SUM(total_amount),0) AS n FROM orders WHERE status = 'DELIVERED'");
    expect(k.revenue).toEqual(expect.objectContaining({ consultations: consult, medicines: meds, total: consult + meds }));
    expect(k.revenue.thisMonth).toBeLessThanOrEqual(k.revenue.total);
  });

  test('charts: 7 consecutive days ending today, departments, revenue', async () => {
    const { charts } = (await call('get', '/admin/dashboard', admin)).body;
    const dates = charts.appointmentsLast7Days.map((d) => d.date);
    expect(dates).toHaveLength(7);
    expect(dates[6]).toBe(nowInClinic().date);
    expect(dates[0]).toBe(addDays(nowInClinic().date, -6));
    expect(charts.appointmentsLast7Days.every((d) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/.test(d.label))).toBe(true);
    expect(charts.appointmentsLast7Days[6].count).toBe(4); // Dr. Rao's four patients today (seed)
    expect(charts.patientsByDepartment.length).toBeGreaterThan(2);
    expect(charts.patientsByDepartment.every((d) => d.patients > 0)).toBe(true);
    expect(charts.revenueLast7Days).toHaveLength(7);
    expect(charts.revenueLast7Days.every((d) => d.total === d.consultations + d.medicines)).toBe(true);
  });

  test('tables: latest appointments, low stock, recent registrations', async () => {
    const d = (await call('get', '/admin/dashboard', admin)).body;
    expect(d.latestAppointments.length).toBe(8);
    expect(d.latestAppointments[0]).toEqual(expect.objectContaining({ patient: expect.any(String), doctor: expect.any(String), status: expect.any(String) }));
    expect(d.lowStock.every((m) => m.stock < 10)).toBe(true);
    expect(d.lowStock.length).toBeGreaterThan(0);
    expect(d.recentRegistrations.length).toBe(8);
    expect(JSON.stringify(d)).not.toMatch(/password/i);
  });

  test('deleting an appointment in the database changes the dashboard count (no hard-coded numbers)', async () => {
    const before = (await call('get', '/admin/dashboard', admin)).body.kpis.todaysAppointments;
    await db.query("UPDATE appointments SET status = 'CANCELLED' WHERE id = 1");
    try {
      expect((await call('get', '/admin/dashboard', admin)).body.kpis.todaysAppointments).toBe(before - 1);
    } finally {
      await db.query("UPDATE appointments SET status = 'CONFIRMED' WHERE id = 1");
    }
  });

  test('a new patient raises the patient count', async () => {
    const before = (await call('get', '/admin/dashboard', admin)).body.kpis.totalPatients;
    await call('post', '/admin/patients', admin).send({ name: 'Jest Person', email: 'jest.count@example.com', password: 'secret1' });
    expect((await call('get', '/admin/dashboard', admin)).body.kpis.totalPatients).toBe(before + 1);
  });
});

describe('GET /admin/users', () => {
  test('filters by role, status and search, with pagination', async () => {
    const docs = await call('get', '/admin/users?role=DOCTOR', admin);
    expect(docs.body.pagination.total).toBe(6);
    expect(docs.body.data[0].doctor).toEqual(expect.objectContaining({ specialization: expect.any(String), consultationFee: expect.any(Number) }));
    expect(docs.body.data.every((u) => !('passwordHash' in u) && !('password_hash' in u))).toBe(true);
    expect((await call('get', '/admin/users?role=PATIENT&limit=2&page=2', admin)).body.data).toHaveLength(2);
    expect((await call('get', '/admin/users?q=cardio', admin)).body.data.map((u) => u.name)).toEqual(['Dr. Ananya Rao']);
    expect((await call('get', '/admin/users?status=inactive', admin)).body.data.every((u) => !u.isActive)).toBe(true);
    expect((await call('get', '/admin/users?role=NURSE', admin)).status).toBe(400);
    expect((await call('get', '/admin/users?q=%25', admin)).body.data).toHaveLength(0);
  });
});

describe('creating accounts', () => {
  const doctor = (over = {}) => ({
    name: 'Dr. Jest Tester', email: 'jest.doc@example.com', password: 'secret1', phone: '9876500001',
    specialization: 'Cardiologist', qualifications: 'MBBS', experienceYears: 5, consultationFee: 650, bio: 'Test doctor', ...over,
  });

  test('admin creates a doctor who can log in, shows in search and has working default timings', async () => {
    const res = await call('post', '/admin/doctors', admin).send(doctor());
    expect(res.status).toBe(201);
    expect(res.body.user).toEqual(expect.objectContaining({ role: 'DOCTOR', isActive: true }));
    expect(res.body.user.doctor.timings.weekly.mon.length).toBe(2);
    expect(JSON.stringify(res.body)).not.toMatch(/hash/i);
    const { rows } = await db.query("SELECT password_hash FROM users WHERE email = 'jest.doc@example.com'");
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/); // bcrypt, never the plain text
    expect(rows[0].password_hash).not.toContain('secret1');
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'jest.doc@example.com', password: 'secret1', role: 'DOCTOR' });
    expect(login.status).toBe(200);
    const list = await call('get', '/doctors?q=Jest Tester', priya);
    expect(list.body.data.map((d) => d.name)).toEqual(['Dr. Jest Tester']);
  });

  test('duplicate email is 409; invalid fields are 400 with field names', async () => {
    expect((await call('post', '/admin/doctors', admin).send(doctor({ email: 'dr.rao@medicare.in' }))).status).toBe(409);
    const bad = await call('post', '/admin/doctors', admin).send(doctor({ email: 'nope', password: '123', phone: '12345', experienceYears: -1, consultationFee: -5, specialization: '' }));
    expect(bad.status).toBe(400);
    expect(bad.body.errors.map((e) => e.field).sort()).toEqual(['consultationFee', 'email', 'experienceYears', 'password', 'phone', 'specialization']);
    const t = await call('post', '/admin/doctors', admin).send(doctor({ timings: { slotMinutes: 7, weekly: { mon: [['11:00', '10:00']] } } }));
    expect(t.status).toBe(400);
    const overlap = await call('post', '/admin/doctors', admin).send(doctor({ timings: { slotMinutes: 30, weekly: { mon: [['10:00', '12:00'], ['11:00', '13:00']] } } }));
    expect(overlap.status).toBe(400);
  });

  test('a failed create leaves nothing behind (transaction)', async () => {
    // force the doctor-profile insert to fail AFTER the user row was written
    await db.query("CREATE FUNCTION jest_boom() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'jest boom'; END $$ LANGUAGE plpgsql");
    await db.query('CREATE TRIGGER jest_boom_trg BEFORE INSERT ON doctors FOR EACH ROW EXECUTE FUNCTION jest_boom()');
    try {
      const res = await call('post', '/admin/doctors', admin).send(doctor());
      expect(res.status).toBe(500);
      const n = Number((await db.query("SELECT COUNT(*) AS n FROM users WHERE email = 'jest.doc@example.com'")).rows[0].n);
      expect(n).toBe(0); // the user row was rolled back with the failed profile
    } finally {
      await db.query('DROP TRIGGER jest_boom_trg ON doctors');
      await db.query('DROP FUNCTION jest_boom()');
    }
  });

  test('admin creates patients and staff; public registration still cannot create staff', async () => {
    const p = await call('post', '/admin/patients', admin).send({ name: 'Jest Patient', email: 'jest.pat@example.com', password: 'secret1', age: 40, gender: 'FEMALE', bloodGroup: 'O+', allergies: 'Dust' });
    expect(p.status).toBe(201);
    expect(p.body.user.patient).toEqual(expect.objectContaining({ age: 40, gender: 'FEMALE', bloodGroup: 'O+' }));
    const s = await call('post', '/admin/staff', admin).send({ name: 'Jest Pharm', email: 'jest.ph@example.com', password: 'secret1', role: 'PHARMACIST' });
    expect(s.status).toBe(201);
    expect((await call('post', '/admin/staff', admin).send({ name: 'Jest Doc', email: 'jest.x@example.com', password: 'secret1', role: 'DOCTOR' })).status).toBe(400);
    expect((await call('post', '/admin/patients', admin).send({ name: 'X', email: 'jest.y@example.com', password: 'secret1', bloodGroup: 'Z+' })).status).toBe(400);
    const reg = await request(app).post('/api/v1/auth/register').send({ name: 'Sneaky', email: 'jest.sneaky@example.com', password: 'secret1', role: 'ADMIN' });
    expect((await db.query("SELECT role FROM users WHERE email = 'jest.sneaky@example.com'")).rows.every((r) => r.role === 'PATIENT')).toBe(true);
    expect([201, 400]).toContain(reg.status);
  });

  test('updating a doctor and a patient', async () => {
    const id = (await call('post', '/admin/doctors', admin).send(doctor())).body.user.id;
    const up = await call('put', `/admin/doctors/${id}`, admin).send({
      name: 'Dr. Jest Updated', phone: '9876500002', specialization: 'Neurologist', qualifications: 'MD', experienceYears: 9, consultationFee: 1200, bio: null,
    });
    expect(up.status).toBe(200);
    expect(up.body.user.doctor).toEqual(expect.objectContaining({ specialization: 'Neurologist', consultationFee: 1200 }));
    expect((await call('get', `/doctors/${up.body.user.doctor.id}`, priya)).body.consultationFee).toBe(1200); // live in the patient view
    const pid = (await call('post', '/admin/patients', admin).send({ name: 'Jest Patient', email: 'jest.pat@example.com', password: 'secret1' })).body.user.id;
    expect((await call('put', `/admin/patients/${pid}`, admin).send({ name: 'Jest Patient 2', phone: null, age: 33 })).body.user.patient.age).toBe(33);
    expect((await call('put', `/admin/patients/${id}`, admin).send({ name: 'x y' })).status).toBe(404); // a doctor id is not a patient
    expect((await call('put', '/admin/doctors/99999', admin).send({ name: 'Nobody', specialization: 'xx', experienceYears: 1, consultationFee: 1 })).status).toBe(404);
  });
});

describe('PATCH /admin/users/:id/status', () => {
  const nair = async () => (await db.query("SELECT id FROM users WHERE email = 'dr.nair@medicare.in'")).rows[0].id;
  const setActive = (id, active) => call('patch', `/admin/users/${id}/status`, admin).send({ active });

  test('deactivating a doctor hides them, blocks login and existing tokens, and reports upcoming bookings', async () => {
    const nairToken = await loginWith(app, { email: 'dr.nair@medicare.in', password: 'doctor123' });
    const id = await nair();
    const res = await setActive(id, false);
    expect(res.status).toBe(200);
    expect(res.body.user.isActive).toBe(false);
    expect(res.body.user.doctor.isAvailable).toBe(false);
    expect(res.body.affectedUpcomingAppointments).toBeGreaterThanOrEqual(0);
    expect((await call('get', '/doctors?q=nair', priya)).body.data).toHaveLength(0); // R9
    expect((await call('get', '/appointments/queue', nairToken)).status).toBe(401); // old token stops working at once
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'dr.nair@medicare.in', password: 'doctor123' });
    expect(login.status).toBe(403);
    expect((await setActive(id, true)).body.user.doctor.isAvailable).toBe(true);
    expect((await call('get', '/doctors?q=nair', priya)).body.data).toHaveLength(1);
  });

  test('existing bookings with a deactivated doctor stay in the history', async () => {
    const id = await nair();
    const before = Number((await db.query('SELECT COUNT(*) AS n FROM appointments a JOIN doctors d ON d.id = a.doctor_id WHERE d.user_id = $1', [id])).rows[0].n);
    await setActive(id, false);
    const after = Number((await db.query('SELECT COUNT(*) AS n FROM appointments a JOIN doctors d ON d.id = a.doctor_id WHERE d.user_id = $1', [id])).rows[0].n);
    expect(after).toBe(before);
  });

  test('an admin cannot deactivate themselves; unknown user is 404; body is validated', async () => {
    const me = (await call('get', '/auth/me', admin)).body.user.id;
    expect((await setActive(me, false)).status).toBe(400);
    expect((await setActive(99999, false)).status).toBe(404);
    expect((await call('patch', '/admin/users/2/status', admin).send({ active: 'no' })).status).toBe(400);
    expect((await call('patch', '/admin/users/abc/status', admin).send({ active: true })).status).toBe(400);
  });
});

describe('admin sees and manages all appointments', () => {
  test('lists everyone’s appointments and can filter by doctor, status and date', async () => {
    const all = await call('get', '/appointments?view=all&limit=50', admin);
    expect(new Set(all.body.data.map((a) => a.doctor.id)).size).toBeGreaterThan(3);
    expect(new Set(all.body.data.map((a) => a.patient.id)).size).toBeGreaterThan(3);
    const one = await call('get', '/appointments?view=all&doctorId=2&limit=50', admin);
    expect(one.body.data.every((a) => a.doctor.id === 2)).toBe(true);
    expect((await call('get', '/appointments?view=all&status=CANCELLED', admin)).body.data.every((a) => a.status === 'CANCELLED')).toBe(true);
    expect((await call('get', `/appointments?date=${nowInClinic().date}&limit=50`, admin)).body.data.length).toBeGreaterThanOrEqual(4);
    // a doctor passing someone else's doctorId gets only their own rows
    expect((await call('get', '/appointments?view=all&doctorId=2&limit=50', rao)).body.data.every((a) => a.doctor.id === 1)).toBe(true);
  });

  test('admin books on behalf of a patient and can reschedule and cancel it', async () => {
    await openCalendars(1);
    const date = addDays(nowInClinic().date, 1);
    const book = await call('post', '/appointments', admin).send({ doctorId: 1, patientId: 3, date, time: '09:00', reason: 'jest walk-in' });
    expect(book.status).toBe(201);
    expect(book.body.appointment.patient.id).toBe(3);
    const id = book.body.appointment.id;
    expect((await call('patch', `/appointments/${id}/reschedule`, admin).send({ date, time: '09:30' })).body.appointment.time).toBe('09:30');
    expect((await call('patch', `/appointments/${id}/cancel`, admin)).body.appointment.status).toBe('CANCELLED');
    expect((await call('post', '/appointments', admin).send({ doctorId: 1, patientId: 99999, date, time: '10:00', reason: 'jest nobody' })).status).toBe(404);
  });
});

describe('GET /admin/search', () => {
  test('finds users, appointments, medicines, orders and prescriptions', async () => {
    const res = await call('get', '/admin/search?q=priya', admin);
    expect(res.status).toBe(200);
    expect(res.body.users.map((u) => u.name)).toContain('Priya Patel');
    expect(res.body.appointments.length).toBeGreaterThan(0);
    expect(res.body.orders.length).toBeGreaterThan(0);
    expect(res.body.prescriptions.length).toBeGreaterThan(0);
    expect((await call('get', '/admin/search?q=paracet', admin)).body.medicines.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });
  test('needs at least 2 characters; wildcards are literal', async () => {
    expect((await call('get', '/admin/search?q=a', admin)).status).toBe(400);
    expect((await call('get', '/admin/search?q=%25%25', admin)).body.users).toHaveLength(0);
  });
});

describe('GET /admin/export/:type (CSV)', () => {
  test.each(['appointments', 'patients', 'doctors', 'orders', 'medicines'])('%s exports as CSV', async (type) => {
    const res = await call('get', `/admin/export/${type}`, admin);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toContain(`medicare-${type}.csv`);
    const lines = res.text.replace('\ufeff', '').trim().split('\r\n');
    expect(lines.length).toBeGreaterThan(3);
    expect(lines[0]).toMatch(/ID|Order/);
    expect(res.text).not.toMatch(/password/i);
  });
  test('rejects unknown export types', async () => {
    expect((await call('get', '/admin/export/users', admin)).status).toBe(400);
    expect((await call('get', '/admin/export/passwords', admin)).status).toBe(400);
  });
  test('cells that look like formulas are neutralised (CSV injection)', async () => {
    await db.query("INSERT INTO medicines (name, category, price, stock, expiry_date) VALUES ('=HYPERLINK(\"http://evil\")', 'Test', 1, 5, '2030-01-01')");
    try {
      const text = (await call('get', '/admin/export/medicines', admin)).text;
      expect(text).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");
      expect(text).not.toMatch(/(^|,)=HYPERLINK/m);
    } finally {
      await db.query("DELETE FROM medicines WHERE name LIKE '=HYPERLINK%'");
    }
  });
});
