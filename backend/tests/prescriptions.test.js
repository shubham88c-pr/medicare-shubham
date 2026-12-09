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

let rao; let khan; let priya; let aarav; let rohan; let admin; let pharma;
beforeAll(async () => {
  [rao, khan, priya, aarav, rohan, admin, pharma] = await Promise.all([
    loginAs(app, 'DOCTOR'), loginWith(app, { email: 'dr.khan@medicare.in', password: 'doctor123' }),
    loginWith(app, PATIENTS.priya), loginWith(app, PATIENTS.aarav), loginWith(app, PATIENTS.rohan),
    loginAs(app, 'ADMIN'), loginAs(app, 'PHARMACIST'),
  ]);
});

// Seed facts used below: Rao's appointments today are #1 (Aarav), #2 (Priya), #3 (Rohan) CONFIRMED and #4 (Sneha) COMPLETED.
// #11 (Neha, 30 days ago) is COMPLETED without a prescription. Prescriptions 1-4 exist.
const item = (medicineId, over = {}) => ({ medicineId, dose: '1 tab', frequency: 'Twice daily', duration: '5 days', quantity: 10, ...over });
const writeRx = (token, over = {}) => call('post', '/prescriptions', token).send({ appointmentId: 4, notes: 'Rest and fluids', items: [item(1), item(2)], ...over });

afterEach(async () => {
  await db.query('DELETE FROM prescriptions WHERE id > 4');
  await db.query("UPDATE appointments SET status = 'CONFIRMED' WHERE id IN (1, 2, 3)");
});

describe('doctor queue', () => {
  test('shows only the signed-in doctor’s patients for today, in slot order, with a summary', async () => {
    const res = await call('get', '/appointments/queue', rao);
    expect(res.status).toBe(200);
    expect(res.body.date).toBe(nowInClinic().date);
    expect(res.body.data.map((a) => a.id)).toEqual([1, 2, 3, 4]);
    expect(res.body.data.every((a) => a.doctor.id === 1)).toBe(true);
    const times = res.body.data.map((a) => a.time);
    expect(times).toEqual([...times].sort());
    expect(res.body.summary).toEqual({ total: 4, confirmed: 3, completed: 1, noShow: 0, cancelled: 0 });
    expect(res.body.data[0].patient).toEqual(expect.objectContaining({ name: 'Aarav Sharma', age: 34 }));
  });

  test('another doctor’s queue does not contain Dr. Rao’s patients', async () => {
    const res = await call('get', '/appointments/queue', khan);
    expect(res.status).toBe(200);
    expect(res.body.data.every((a) => a.doctor.id === 2)).toBe(true);
    expect(res.body.data.some((a) => [1, 2, 3, 4].includes(a.id))).toBe(false);
  });

  test('another day can be requested; bad dates are rejected', async () => {
    const day = addDays(nowInClinic().date, -7);
    const res = await call('get', `/appointments/queue?date=${day}`, rao);
    expect(res.body.data.map((a) => a.id)).toEqual([5]);
    expect((await call('get', '/appointments/queue?date=nope', rao)).status).toBe(400);
  });

  test('patients, pharmacists and admins cannot open the doctor queue', async () => {
    expect((await call('get', '/appointments/queue', priya)).status).toBe(403);
    expect((await call('get', '/appointments/queue', pharma)).status).toBe(403);
    expect((await call('get', '/appointments/queue', admin)).status).toBe(403);
    expect((await call('get', '/appointments/queue')).status).toBe(401);
  });

  test('GET /appointments: doctor sees only their own, admin sees everything', async () => {
    const mine = await call('get', '/appointments?view=all&limit=50', rao);
    expect(mine.body.data.every((a) => a.doctor.id === 1)).toBe(true);
    const all = await call('get', '/appointments?view=all&limit=50', admin);
    expect(all.body.pagination.total).toBeGreaterThan(mine.body.pagination.total);
    expect((await call('get', '/appointments', priya)).status).toBe(403);
  });
});

describe('PATCH /appointments/:id/status', () => {
  const mark = (token, id, status) => call('patch', `/appointments/${id}/status`, token).send({ status });

  test('the treating doctor can complete a visit or record a no-show, once', async () => {
    const done = await mark(rao, 2, 'COMPLETED');
    expect(done.status).toBe(200);
    expect(done.body.appointment.status).toBe('COMPLETED');
    expect((await mark(rao, 3, 'NO_SHOW')).body.appointment.status).toBe('NO_SHOW');
    const again = await mark(rao, 2, 'NO_SHOW');
    expect(again.status).toBe(400);
    expect(again.body.message).toMatch(/already completed/);
  });

  test('R6: a different doctor gets 404 and nothing changes', async () => {
    expect((await mark(khan, 2, 'COMPLETED')).status).toBe(404);
    expect((await call('get', '/appointments/2', admin)).body.appointment.status).toBe('CONFIRMED');
  });

  test('a visit on a later day cannot be closed', async () => {
    const { rows } = await db.query("SELECT id FROM appointments WHERE doctor_id = 1 AND status = 'CONFIRMED' AND appointment_date > CURRENT_DATE LIMIT 1");
    const res = await mark(rao, rows[0].id, 'COMPLETED');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/future/);
  });

  test('cancelled appointments cannot be completed', async () => {
    expect((await mark(khan, 13, 'COMPLETED')).status).toBe(400);
  });

  test('only COMPLETED or NO_SHOW are accepted; patients are refused; admin may close a visit', async () => {
    expect((await mark(rao, 2, 'CANCELLED')).status).toBe(400);
    expect((await mark(rao, 2, 'whatever')).status).toBe(400);
    expect((await mark(priya, 2, 'COMPLETED')).status).toBe(403);
    expect((await mark(admin, 2, 'COMPLETED')).status).toBe(200);
  });
});

describe('POST /prescriptions', () => {
  test('doctor writes a prescription for a completed visit of their own patient', async () => {
    const res = await writeRx(rao, { patientId: 1, doctorId: 3 }); // injected ids must be ignored
    expect(res.status).toBe(201);
    const rx = res.body.prescription;
    expect(rx.appointmentId).toBe(4);
    expect(rx.patient.name).toBe('Sneha Reddy');
    expect(rx.doctor.name).toBe('Dr. Ananya Rao');
    expect(rx.items).toHaveLength(2);
    expect(rx.items[0].medicine).toEqual(expect.objectContaining({ name: expect.any(String), stockStatus: expect.any(String) }));
    const { rows } = await db.query('SELECT doctor_id, patient_id FROM prescriptions WHERE id = $1', [rx.id]);
    expect(rows[0]).toEqual({ doctor_id: 1, patient_id: 4 });
  });

  test('it shows up on the appointment as prescriptionId', async () => {
    const rx = (await writeRx(rao)).body.prescription;
    expect((await call('get', '/appointments/4', rao)).body.appointment.prescriptionId).toBe(rx.id);
  });

  test('a visit gets at most one prescription (409)', async () => {
    expect((await writeRx(rao)).status).toBe(201);
    const second = await writeRx(rao);
    expect(second.status).toBe(409);
    expect(second.body.message).toMatch(/already has a prescription/);
  });

  test('the visit must be completed first (400)', async () => {
    const res = await writeRx(rao, { appointmentId: 2 });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/completed/);
  });

  test('R5/R6: a doctor cannot write for someone else’s patient; unknown appointment is 404', async () => {
    expect((await writeRx(khan)).status).toBe(404);
    expect((await writeRx(rao, { appointmentId: 99999 })).status).toBe(404);
    const { rows } = await db.query('SELECT COUNT(*) AS n FROM prescriptions');
    expect(rows[0].n).toBe(4);
  });

  test('patients, pharmacists and admins cannot write prescriptions (403); no token is 401', async () => {
    for (const t of [priya, pharma, admin]) expect((await writeRx(t)).status).toBe(403);
    expect((await call('post', '/prescriptions').send({})).status).toBe(401);
  });

  test('validation: items required, no duplicates, quantity >= 1, fields present', async () => {
    expect((await writeRx(rao, { items: [] })).status).toBe(400);
    expect((await writeRx(rao, { items: [item(1), item(1)] })).status).toBe(400);
    expect((await writeRx(rao, { items: [item(1, { quantity: 0 })] })).status).toBe(400);
    expect((await writeRx(rao, { items: [item(1, { dose: '' })] })).status).toBe(400);
    expect((await writeRx(rao, { items: [item('abc')] })).status).toBe(400);
    expect((await writeRx(rao, { notes: 'x'.repeat(1001) })).status).toBe(400);
    expect((await writeRx(rao, { appointmentId: 'x' })).status).toBe(400);
  });

  test('medicines that are unknown, soft-deleted or expired are refused with the item named', async () => {
    const unknown = await writeRx(rao, { items: [item(99999)] });
    expect(unknown.status).toBe(400);
    expect(unknown.body.errors[0].field).toBe('items.0.medicineId');

    const expired = (await db.query('SELECT id, name FROM medicines WHERE expiry_date < CURRENT_DATE AND is_active LIMIT 1')).rows[0];
    const res = await writeRx(rao, { items: [item(1), item(expired.id)] });
    expect(res.status).toBe(400);
    expect(res.body.errors[0]).toEqual({ field: 'items.1.medicineId', message: `${expired.name} has expired and cannot be prescribed` });

    await db.query('UPDATE medicines SET is_active = FALSE WHERE id = 3');
    try {
      expect((await writeRx(rao, { items: [item(3)] })).status).toBe(400);
    } finally {
      await db.query('UPDATE medicines SET is_active = TRUE WHERE id = 3');
    }
    // nothing was half-saved
    expect((await db.query('SELECT COUNT(*) AS n FROM prescriptions')).rows[0].n).toBe(4);
  });

  test('an out-of-stock medicine can still be prescribed (the patient just cannot buy it yet)', async () => {
    const out = (await db.query('SELECT id FROM medicines WHERE stock = 0 AND expiry_date >= CURRENT_DATE AND is_active LIMIT 1')).rows[0];
    const res = await writeRx(rao, { items: [item(out.id)] });
    expect(res.status).toBe(201);
    expect(res.body.prescription.items[0].medicine.orderable).toBe(false);
  });
});

describe('PUT /prescriptions/:id', () => {
  test('the owner replaces advice and medicines in one step', async () => {
    const rx = (await writeRx(rao)).body.prescription;
    const res = await call('put', `/prescriptions/${rx.id}`, rao).send({ notes: 'Updated advice', items: [item(4, { quantity: 3 })] });
    expect(res.status).toBe(200);
    expect(res.body.prescription.notes).toBe('Updated advice');
    expect(res.body.prescription.items).toHaveLength(1);
    expect(res.body.prescription.items[0].quantity).toBe(3);
  });
  test('a failed edit leaves the old prescription untouched (transaction)', async () => {
    const rx = (await writeRx(rao)).body.prescription;
    expect((await call('put', `/prescriptions/${rx.id}`, rao).send({ notes: 'bad', items: [item(99999)] })).status).toBe(400);
    const after = (await call('get', `/prescriptions/${rx.id}`, rao)).body.prescription;
    expect(after.notes).toBe('Rest and fluids');
    expect(after.items).toHaveLength(2);
  });
  test('another doctor gets 404, a patient 403', async () => {
    const rx = (await writeRx(rao)).body.prescription;
    expect((await call('put', `/prescriptions/${rx.id}`, khan).send({ items: [item(1)] })).status).toBe(404);
    expect((await call('put', `/prescriptions/${rx.id}`, priya).send({ items: [item(1)] })).status).toBe(403);
    expect((await call('put', '/prescriptions/1', admin).send({ items: [item(1)] })).status).toBe(403);
  });
});

describe('reading prescriptions (R6)', () => {
  test('a patient sees only their own', async () => {
    const mine = await call('get', '/prescriptions', priya);
    expect(mine.status).toBe(200);
    expect(mine.body.data.map((r) => r.id).sort()).toEqual([1, 2]);
    expect(mine.body.data.every((r) => r.patient.id === 1)).toBe(true);
    expect((await call('get', '/prescriptions', aarav)).body.data.map((r) => r.id)).toEqual([3]);
    expect((await call('get', '/prescriptions', rohan)).body.data.map((r) => r.id)).toEqual([4]);
  });
  test('opening someone else’s prescription by id is 404', async () => {
    expect((await call('get', '/prescriptions/3', priya)).status).toBe(404);
    expect((await call('get', '/prescriptions/1', aarav)).status).toBe(404);
    expect((await call('get', '/prescriptions/1', priya)).status).toBe(200);
  });
  test('details include medicines with doses, prices and order flags', async () => {
    const rx = (await call('get', '/prescriptions/1', priya)).body.prescription;
    expect(rx.items.map((i) => i.medicine.name)).toEqual(expect.arrayContaining(['Paracetamol 650']));
    expect(rx.items[0]).toEqual(expect.objectContaining({ dose: '1 tab', frequency: expect.any(String), duration: expect.any(String), quantity: expect.any(Number) }));
    expect(rx.items[0].medicine).toEqual(expect.objectContaining({ price: expect.any(Number), orderable: expect.any(Boolean) }));
    expect(rx.doctor.qualifications).toMatch(/MBBS/);
    expect(rx.patient.name).toBe('Priya Patel');
  });
  test('a doctor sees only prescriptions they wrote; admin sees all', async () => {
    expect((await call('get', '/prescriptions', rao)).body.data.every((r) => r.doctor.id === 1)).toBe(true);
    expect((await call('get', '/prescriptions/3', rao)).status).toBe(404); // Dr. Khan's
    expect((await call('get', '/prescriptions?limit=50', admin)).body.pagination.total).toBe(4);
    expect((await call('get', '/prescriptions/3', admin)).status).toBe(200);
  });
  test('search by medicine name, pagination and access rules', async () => {
    const name = (await db.query('SELECT name FROM medicines WHERE id = 7')).rows[0].name; // used in Rx 4 only
    const found = await call('get', `/prescriptions?q=${encodeURIComponent(name)}&limit=50`, admin);
    expect(found.body.data.map((r) => r.id)).toEqual([4]);
    expect((await call('get', '/prescriptions?limit=1&page=2', admin)).body.data).toHaveLength(1);
    expect((await call('get', '/prescriptions', pharma)).status).toBe(403);
    expect((await call('get', '/prescriptions')).status).toBe(401);
    expect((await call('get', '/prescriptions/abc', priya)).status).toBe(400);
  });
});

describe('GET /medicines (catalogue used by the editor and the pharmacy)', () => {
  test('lists medicines with live stock status and expiry flags', async () => {
    const res = await call('get', '/medicines?limit=50', priya);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(15);
    const statuses = new Set(res.body.data.map((m) => m.stockStatus));
    expect(statuses).toEqual(new Set(['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK']));
    for (const m of res.body.data) {
      expect(m.stockStatus === 'LOW_STOCK').toBe(m.stock > 0 && m.stock < 10);
      expect(m.orderable).toBe(m.stock > 0 && !m.isExpired);
    }
    expect(res.body.data.some((m) => m.isExpired)).toBe(true);
  });
  test('search, category and stock filters, pagination', async () => {
    expect((await call('get', '/medicines?q=paracetamol', rao)).body.data.every((m) => /paracetamol/i.test(m.name))).toBe(true);
    const cat = (await call('get', '/medicines/categories', rao)).body.data;
    expect(cat.length).toBeGreaterThan(2);
    const filtered = (await call('get', `/medicines?category=${encodeURIComponent(cat[0])}&limit=50`, rao)).body.data;
    expect(filtered.every((m) => m.category === cat[0])).toBe(true);
    expect((await call('get', '/medicines?stock=out&limit=50', rao)).body.data.every((m) => m.stock === 0)).toBe(true);
    expect((await call('get', '/medicines?stock=low&limit=50', rao)).body.data.every((m) => m.stock > 0 && m.stock < 10)).toBe(true);
    expect((await call('get', '/medicines?stock=expired&limit=50', rao)).body.data.every((m) => m.isExpired)).toBe(true);
    expect((await call('get', '/medicines?limit=5&page=2', rao)).body.data).toHaveLength(5);
    expect((await call('get', '/medicines?q=%25', rao)).body.data).toHaveLength(0);
  });
  test('deactivated medicines are hidden from patients and doctors but visible to the pharmacist on request', async () => {
    await db.query('UPDATE medicines SET is_active = FALSE WHERE id = 3');
    try {
      expect((await call('get', '/medicines?limit=50', priya)).body.data.some((m) => m.id === 3)).toBe(false);
      expect((await call('get', '/medicines?limit=50&includeInactive=true', priya)).body.data.some((m) => m.id === 3)).toBe(false);
      expect((await call('get', '/medicines?limit=50&includeInactive=true', pharma)).body.data.some((m) => m.id === 3)).toBe(true);
    } finally {
      await db.query('UPDATE medicines SET is_active = TRUE WHERE id = 3');
    }
  });
  test('needs a login and rejects bad filters', async () => {
    expect((await call('get', '/medicines')).status).toBe(401);
    expect((await call('get', '/medicines?stock=plenty', priya)).status).toBe(400);
  });
  test('a price changed in the database shows up at once', async () => {
    await db.query('UPDATE medicines SET price = 77 WHERE id = 1');
    try {
      expect((await call('get', '/medicines?q=Paracetamol', priya)).body.data[0].price).toBe(77);
    } finally {
      await db.query('UPDATE medicines SET price = (SELECT price FROM medicines WHERE id = 1) WHERE id = 1');
    }
  });
});
