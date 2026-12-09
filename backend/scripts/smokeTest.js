'use strict';
/**
 * Live smoke test: talks to the RUNNING backend over HTTP (default http://localhost:5000/api/v1)
 * and checks the rules the task cares about most. Start the backend first (npm run dev), then:
 *
 *     npm run smoke
 *
 * It needs Node 18+ (built-in fetch) and the demo data from the seed. Almost everything is read-only; the
 * double-booking race books one free slot and cancels it again (it leaves one CANCELLED row behind).
 */
const BASE = process.env.API_URL || 'http://localhost:5000/api/v1';
const PASSWORD = { admin: 'admin123', doctor: 'doctor123', patient: 'patient123', pharma: 'pharma123' };
let passed = 0;
let failed = 0;

function check(name, ok, detail = '') {
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n        -> ${detail}`}`);
}

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  return { status: res.status, data };
}

async function login(email, kind) {
  const r = await api('POST', '/auth/login', { body: { email, password: PASSWORD[kind] } });
  if (r.status !== 200) throw new Error(`Cannot log in as ${email} (HTTP ${r.status}). Is the demo data loaded?`);
  return r.data.token;
}

const addDays = (date, n) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function main() {
  console.log(`MediCare live smoke test against ${BASE}\n`);

  // ---------------------------------------------------------------- 1. the system is up, every role can sign in
  console.log('1. System and sign-in');
  const health = await api('GET', '/health');
  check('API is up and the database answers', health.status === 200 && health.data.database === 'up');
  const meta = await api('GET', '/meta');
  check('clinic timezone and date are served by the API', meta.status === 200 && /^\d{4}-\d{2}-\d{2}$/.test(meta.data.today), JSON.stringify(meta.data));
  const roles = {
    ADMIN: ['admin@medicare.in', 'admin'], DOCTOR: ['dr.rao@medicare.in', 'doctor'],
    PATIENT: ['priya@medicare.in', 'patient'], PHARMACIST: ['pharma@medicare.in', 'pharma'],
  };
  const tokens = {};
  for (const [role, [email, kind]] of Object.entries(roles)) {
    const r = await api('POST', '/auth/login', { body: { email, password: PASSWORD[kind] } });
    check(`${role} can sign in and gets the ${role} role`, r.status === 200 && r.data.user.role === role && !JSON.stringify(r.data).includes('password'), JSON.stringify(r.data));
    tokens[role] = r.data && r.data.token;
  }
  const bad = await api('POST', '/auth/login', { body: { email: 'priya@medicare.in', password: 'wrong-password-1' } });
  check('a wrong password is refused (401)', bad.status === 401);

  // ---------------------------------------------------------------- 2. security: 401 / 403 / 404, no data leaks
  console.log('\n2. Security and role rules');
  check('no token -> 401', (await api('GET', '/auth/me')).status === 401);
  check('garbage token -> 401', (await api('GET', '/auth/me', { token: 'not.a.token' })).status === 401);
  check('patient opening the admin dashboard -> 403', (await api('GET', '/admin/dashboard', { token: tokens.PATIENT })).status === 403);
  check('patient opening the pharmacist dashboard -> 403', (await api('GET', '/pharmacy/dashboard', { token: tokens.PATIENT })).status === 403);
  check('doctor opening the pharmacist dashboard -> 403', (await api('GET', '/pharmacy/dashboard', { token: tokens.DOCTOR })).status === 403);
  check('pharmacist opening the doctor queue -> 403', (await api('GET', '/appointments/queue', { token: tokens.PHARMACIST })).status === 403);
  check('admin CAN open the admin dashboard', (await api('GET', '/admin/dashboard', { token: tokens.ADMIN })).status === 200);
  const mine = await api('GET', '/prescriptions?limit=50', { token: tokens.PATIENT });
  const mineIds = new Set((mine.data.data || []).map((p) => p.id));
  const others = await api('GET', '/prescriptions?limit=50', { token: tokens.ADMIN });
  const foreign = (others.data.data || []).find((p) => !mineIds.has(p.id));
  if (foreign) {
    const peek = await api('GET', `/prescriptions/${foreign.id}`, { token: tokens.PATIENT });
    check("a patient cannot open another patient's prescription (404, nothing leaks)", peek.status === 404 && !JSON.stringify(peek.data).includes(foreign.patient.name), `status ${peek.status}`);
  } else {
    check("another patient's prescription exists to test with", false, 'seed data has only one patient with prescriptions');
  }
  const apptList = await api('GET', '/appointments/mine?view=all&limit=50', { token: tokens.PATIENT });
  check("a patient's appointment list contains only their own", apptList.status === 200 && new Set(apptList.data.data.map((a) => a.patient.id)).size === 1);
  const inj = await api('GET', `/doctors?q=${encodeURIComponent("'; DROP TABLE doctors; --")}`, { token: tokens.PATIENT });
  const still = await api('GET', '/doctors', { token: tokens.PATIENT });
  check('SQL-injection style search is harmless and the doctors table is intact', inj.status === 200 && still.status === 200 && still.data.data.length > 0);

  // ---------------------------------------------------------------- 3. pharmacy stock rules
  console.log('\n3. Pharmacy stock rules (nothing is ordered, so stock never changes)');
  const meds = (await api('GET', '/medicines?limit=50', { token: tokens.PATIENT })).data.data;
  const inStock = meds.find((m) => m.orderable);
  const outOfStock = meds.find((m) => m.stock === 0 && !m.isExpired);
  const expired = meds.find((m) => m.isExpired);
  check('the catalogue has in-stock, low/out-of-stock and expired medicines to test with', Boolean(inStock && outOfStock && expired));
  if (inStock) {
    const r = await api('POST', '/orders', { token: tokens.PATIENT, body: { items: [{ medicineId: inStock.id, quantity: Math.min(100, inStock.stock + 1) }] } });
    check(`ordering one more than the stock fails with "Only ${inStock.stock} left" (400)`, inStock.stock >= 100 || (r.status === 400 && r.data.message === `Only ${inStock.stock} left in stock for ${inStock.name}`), `${r.status} ${r.data && r.data.message}`);
    const after = (await api('GET', `/medicines?q=${encodeURIComponent(inStock.name)}&limit=5`, { token: tokens.PATIENT })).data.data.find((m) => m.id === inStock.id);
    check('stock is unchanged after the refused order', after.stock === inStock.stock);
  }
  if (outOfStock) {
    const r = await api('POST', '/orders', { token: tokens.PATIENT, body: { items: [{ medicineId: outOfStock.id, quantity: 1 }] } });
    check(`ordering the out-of-stock medicine fails clearly (${outOfStock.name})`, r.status === 400 && /out of stock/i.test(r.data.message), `${r.status} ${r.data && r.data.message}`);
  }
  if (expired) {
    const r = await api('POST', '/orders', { token: tokens.PATIENT, body: { items: [{ medicineId: expired.id, quantity: 1 }] } });
    check(`ordering the expired medicine fails clearly (${expired.name})`, r.status === 400 && /expired/i.test(r.data.message), `${r.status} ${r.data && r.data.message}`);
  }
  const neg = await api('POST', '/medicines', { token: tokens.PHARMACIST, body: { name: 'Smoke Negative', category: 'Test', price: -5, stock: -1, expiryDate: '2030-01-01' } });
  check('a negative price/stock is rejected (400)', neg.status === 400);

  // ---------------------------------------------------------------- 4. double-booking
  console.log('\n4. Double-booking');
  const upcoming = await api('GET', '/appointments/mine?view=upcoming&limit=50', { token: tokens.PATIENT });
  const taken = (upcoming.data.data || [])[0];
  if (taken) {
    const aarav = await login('aarav@medicare.in', 'patient');
    const r = await api('POST', '/appointments', { token: aarav, body: { doctorId: taken.doctor.id, date: taken.date, time: taken.time, reason: 'smoke test, same slot' } });
    check(`a second patient cannot take an already booked slot (${taken.doctor.name}, ${taken.date} ${taken.time})`, r.status === 409 && /already booked/i.test(r.data.message), `${r.status} ${r.data && r.data.message}`);
  } else {
    check('Priya has an upcoming appointment to test with', false, 'run: npm run db:reset');
  }

  // three patients click the same FREE slot at the same moment: exactly one may win
  const today = meta.data.today;
  const avail = (await api('GET', '/doctors/5/availability?days=40', { token: tokens.PATIENT })).data.days;
  const day = avail.find((d) => d.date >= addDays(today, 10) && d.working && d.freeSlots > 0); // far from the seed's own bookings
  if (day) {
    const slot = (await api('GET', `/doctors/5/slots?date=${day.date}`, { token: tokens.PATIENT })).data.slots.find((s) => s.status === 'AVAILABLE');
    const people = [tokens.PATIENT, await login('aarav@medicare.in', 'patient'), await login('rohan@medicare.in', 'patient')];
    const results = await Promise.all(people.map((token) => api('POST', '/appointments', { token, body: { doctorId: 5, date: day.date, time: slot.time, reason: 'smoke test race' } })));
    const codes = results.map((r) => r.status).sort();
    check(`3 simultaneous bookings of one slot: exactly one wins (got ${codes.join(', ')})`, JSON.stringify(codes) === '[201,409,409]');
    const winnerIndex = results.findIndex((r) => r.status === 201);
    const after = (await api('GET', `/doctors/5/slots?date=${day.date}`, { token: tokens.PATIENT })).data.slots.find((s) => s.time === slot.time);
    check('the slot now shows as BOOKED for everyone', after.status === 'BOOKED');
    if (winnerIndex >= 0) {
      const c = await api('PATCH', `/appointments/${results[winnerIndex].data.appointment.id}/cancel`, { token: people[winnerIndex] });
      check('cancelling frees the slot again', c.status === 200);
      const freed = (await api('GET', `/doctors/5/slots?date=${day.date}`, { token: tokens.PATIENT })).data.slots.find((s) => s.time === slot.time);
      check('the cancelled slot can be booked by someone else', freed.status === 'AVAILABLE');
    }
  } else {
    check('a free slot exists for the race test', false, 'no free slot in the next 40 days for Dr. Shah');
  }

  // ---------------------------------------------------------------- 5. live data: nothing hard-coded
  console.log('\n5. Live data');
  const dash = (await api('GET', '/admin/dashboard', { token: tokens.ADMIN })).data;
  check('admin dashboard numbers and chart data come from the API', dash.kpis.doctors >= 1 && dash.charts.appointmentsLast7Days.length === 7 && dash.charts.patientsByDepartment.length > 0, JSON.stringify(dash.kpis));
  const queue = (await api('GET', '/appointments/queue', { token: tokens.DOCTOR })).data;
  check(`Dr. Rao's queue is scoped to Dr. Rao (${queue.data.length} patients for ${queue.date})`, queue.data.every((a) => a.doctor.name === 'Dr. Ananya Rao'));

  console.log(`\n${failed === 0 ? 'ALL GOOD' : 'PROBLEMS FOUND'}: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(`\nSmoke test could not run: ${err.message}`);
  console.error('Is the backend running (npm run dev in backend/)? Is API_URL correct?');
  process.exit(2);
});
