'use strict';
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/db');
const { loginAs, loginWith, PATIENTS } = require('./helpers');

const call = (method, path, token) => {
  const r = request(app)[method](`/api/v1${path}`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};

let priya; let aarav; let rohan; let sneha; let neha; let rao; let pharma; let admin;
let originalStock;

beforeAll(async () => {
  [priya, aarav, rohan, sneha, neha, rao, pharma, admin] = await Promise.all([
    loginWith(app, PATIENTS.priya), loginWith(app, PATIENTS.aarav), loginWith(app, PATIENTS.rohan),
    loginWith(app, { email: 'sneha@medicare.in', password: 'patient123' }),
    loginWith(app, { email: 'neha@medicare.in', password: 'patient123' }),
    loginAs(app, 'DOCTOR'), loginAs(app, 'PHARMACIST'), loginAs(app, 'ADMIN'),
  ]);
  originalStock = (await db.query('SELECT id, stock FROM medicines')).rows;
});

// Seed medicines used here: 1 Paracetamol (120), 2 Cetirizine (8, low), 3 Azithromycin (0, out),
// 4 Vitamin C (200), 5 Omeprazole (85), 6 Amoxicillin (60), 18 Domperidone (expired).
afterEach(async () => {
  await db.query('DELETE FROM orders WHERE id > 4');
  for (const m of originalStock) await db.query('UPDATE medicines SET stock = $1, is_active = TRUE, price = (SELECT price FROM medicines WHERE id = $2) WHERE id = $2', [m.stock, m.id]);
  await db.query("DELETE FROM medicines WHERE name LIKE 'Jest %'");
});
const stockOf = async (id) => (await db.query('SELECT stock FROM medicines WHERE id = $1', [id])).rows[0].stock;
const order = (token, items, extra = {}) => call('post', '/orders', token).send({ items, ...extra });
const line = (medicineId, quantity) => ({ medicineId, quantity });

describe('POST /orders: access', () => {
  test('401 without a token; doctors, pharmacists and admins cannot place orders (403)', async () => {
    expect((await call('post', '/orders').send({})).status).toBe(401);
    for (const t of [rao, pharma, admin]) expect((await order(t, [line(1, 1)])).status).toBe(403);
  });
});

describe('POST /orders: placing an order (R4)', () => {
  test('creates the order, takes the stock, computes the total on the server', async () => {
    const [{ price: p1 }, { price: p6 }] = (await db.query('SELECT price FROM medicines WHERE id IN (1, 6) ORDER BY id')).rows;
    const res = await order(priya, [{ ...line(1, 2), price: 1 }, line(6, 1)], { total: 1 }); // client price/total must be ignored
    expect(res.status).toBe(201);
    const o = res.body.order;
    expect(o.status).toBe('PENDING');
    expect(o.patient.name).toBe('Priya Patel');
    expect(o.total).toBeCloseTo(p1 * 2 + p6, 2);
    expect(o.items.map((i) => [i.medicineId, i.quantity, i.unitPrice])).toEqual([[1, 2, p1], [6, 1, p6]]);
    expect(await stockOf(1)).toBe(118);
    expect(await stockOf(6)).toBe(59);
  });

  test('the order keeps the price paid even if the medicine price changes later', async () => {
    const o = (await order(priya, [line(1, 1)])).body.order;
    await db.query('UPDATE medicines SET price = 999 WHERE id = 1');
    const again = (await call('get', `/orders/${o.id}`, priya)).body.order;
    expect(again.total).toBe(o.total);
    expect(again.items[0].unitPrice).toBe(o.items[0].unitPrice);
  });

  test('out of stock: clear message, nothing changes', async () => {
    const res = await order(priya, [line(3, 1)]);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Azithromycin 250 is out of stock');
    expect((await db.query('SELECT COUNT(*) AS n FROM orders')).rows[0].n).toBe(4);
  });

  test('asking for more than is left fails with "Only N left" and does not cap silently', async () => {
    const res = await order(priya, [line(2, 12)]);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Only 8 left in stock for Cetirizine 10mg');
    expect(res.body.errors[0].field).toBe('items.0.quantity');
    expect(await stockOf(2)).toBe(8);
  });

  test('the last units can be bought exactly, then it is out of stock', async () => {
    await db.query('UPDATE medicines SET stock = 3 WHERE id = 5');
    expect((await order(priya, [line(5, 4)])).body.message).toBe('Only 3 left in stock for Omeprazole 20mg');
    expect((await order(priya, [line(5, 3)])).status).toBe(201);
    expect(await stockOf(5)).toBe(0);
    expect((await order(aarav, [line(5, 1)])).body.message).toBe('Omeprazole 20mg is out of stock');
  });

  test('R8: expired, deactivated and unknown medicines are refused', async () => {
    const expired = await order(priya, [line(18, 1)]);
    expect(expired.status).toBe(400);
    expect(expired.body.message).toMatch(/Domperidone 10mg has expired/);
    await db.query('UPDATE medicines SET is_active = FALSE WHERE id = 4');
    expect((await order(priya, [line(4, 1)])).status).toBe(400);
    expect((await order(priya, [line(99999, 1)])).status).toBe(400);
  });

  test('all or nothing: one bad line rolls back the good ones', async () => {
    const before = await stockOf(1);
    const res = await order(priya, [line(1, 5), line(3, 1)]); // Paracetamol is fine, Azithromycin is out
    expect(res.status).toBe(400);
    expect(await stockOf(1)).toBe(before);
    expect((await db.query('SELECT COUNT(*) AS n FROM orders')).rows[0].n).toBe(4);
    expect((await db.query('SELECT COUNT(*) AS n FROM order_items')).rows[0].n).toBe(8);
  });

  test('a failure while writing the lines also rolls the stock back (transaction)', async () => {
    const before = await stockOf(1);
    // make the order_items insert fail halfway: a trigger-free way is a unique clash on a pre-made order id
    await db.query('CREATE OR REPLACE FUNCTION jest_fail() RETURNS trigger AS $$ BEGIN IF NEW.medicine_id = 6 THEN RAISE EXCEPTION \'jest boom\'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql');
    await db.query('CREATE TRIGGER jest_fail_trg BEFORE INSERT ON order_items FOR EACH ROW EXECUTE FUNCTION jest_fail()');
    try {
      const res = await order(priya, [line(1, 5), line(6, 1)]);
      expect(res.status).toBe(500);
      expect(await stockOf(1)).toBe(before);
      expect(await stockOf(6)).toBe(60);
      expect((await db.query('SELECT COUNT(*) AS n FROM orders')).rows[0].n).toBe(4);
    } finally {
      await db.query('DROP TRIGGER jest_fail_trg ON order_items');
      await db.query('DROP FUNCTION jest_fail()');
    }
  });

  test('race: five patients buy the last 3 units at once, exactly 3 succeed and stock never goes below 0', async () => {
    await db.query('UPDATE medicines SET stock = 3 WHERE id = 4');
    const results = await Promise.all([priya, aarav, rohan, sneha, neha].map((t) => order(t, [line(4, 1)])));
    expect(results.map((r) => r.status).sort()).toEqual([201, 201, 201, 400, 400]);
    expect(await stockOf(4)).toBe(0);
    const failed = results.filter((r) => r.status === 400);
    expect(failed.every((r) => /out of stock/.test(r.body.message))).toBe(true);
  });

  test('race: two orders of 2 against 3 units: one wins, the other is told "Only 1 left"', async () => {
    await db.query('UPDATE medicines SET stock = 3 WHERE id = 4');
    const [a, b] = await Promise.all([order(priya, [line(4, 2)]), order(aarav, [line(4, 2)])]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    expect([a, b].find((r) => r.status === 400).body.message).toBe('Only 1 left in stock for Vitamin C 500mg');
    expect(await stockOf(4)).toBe(1);
  });

  test('two carts that share medicines in opposite orders do not deadlock', async () => {
    const jobs = [];
    for (let i = 0; i < 6; i += 1) {
      jobs.push(order(i % 2 ? priya : aarav, i % 2 ? [line(1, 1), line(6, 1)] : [line(6, 1), line(1, 1)]));
    }
    const res = await Promise.all(jobs);
    expect(res.every((r) => r.status === 201)).toBe(true);
    expect(await stockOf(1)).toBe(114);
    expect(await stockOf(6)).toBe(54);
  });

  test('the database refuses negative stock even if the API were bypassed', async () => {
    await expect(db.query('UPDATE medicines SET stock = -1 WHERE id = 1')).rejects.toMatchObject({ code: '23514' });
  });

  test('validation: empty cart, duplicates, bad quantities', async () => {
    expect((await order(priya, [])).status).toBe(400);
    expect((await order(priya, [line(1, 1), line(1, 2)])).status).toBe(400);
    expect((await order(priya, [line(1, 0)])).status).toBe(400);
    expect((await order(priya, [line(1, 101)])).status).toBe(400);
    expect((await order(priya, [line(1, 1.5)])).status).toBe(400);
    expect((await order(priya, [{ medicineId: 'x', quantity: 1 }])).status).toBe(400);
    expect((await call('post', '/orders', priya).send({})).status).toBe(400);
  });

  test('a prescription can only be linked by the patient it belongs to', async () => {
    expect((await order(priya, [line(1, 1)], { prescriptionId: 1 })).body.order.prescriptionId).toBe(1);
    expect((await order(priya, [line(1, 1)], { prescriptionId: 3 })).status).toBe(404); // Aarav's
    expect((await order(priya, [line(1, 1)], { prescriptionId: 999 })).status).toBe(404);
  });
});

describe('reading and cancelling orders (R6)', () => {
  test('/orders/mine returns only the signed-in patient’s orders', async () => {
    const mine = (await call('get', '/orders/mine', priya)).body.data;
    expect(mine.map((o) => o.id).sort()).toEqual([1, 2]);
    expect(mine.every((o) => o.patient.id === 1)).toBe(true);
    expect((await call('get', '/orders/mine', aarav)).body.data.map((o) => o.id)).toEqual([4]);
    expect((await call('get', '/orders/mine?status=PENDING', priya)).body.data.map((o) => o.id)).toEqual([2]);
    expect((await call('get', '/orders/mine', pharma)).status).toBe(403);
  });
  test('opening another patient’s order is 404; staff can open any; doctors cannot', async () => {
    expect((await call('get', '/orders/1', aarav)).status).toBe(404);
    expect((await call('get', '/orders/1', priya)).status).toBe(200);
    expect((await call('get', '/orders/1', pharma)).body.order.items.length).toBeGreaterThan(0);
    expect((await call('get', '/orders/1', admin)).status).toBe(200);
    expect((await call('get', '/orders/1', rao)).status).toBe(403);
    expect((await call('get', '/orders/abc', priya)).status).toBe(400);
  });
  test('cancelling a pending order gives the stock back; delivered or cancelled ones cannot be cancelled', async () => {
    const o = (await order(priya, [line(1, 7), line(6, 2)])).body.order;
    expect(await stockOf(1)).toBe(113);
    const res = await call('patch', `/orders/${o.id}/cancel`, priya);
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('CANCELLED');
    expect(await stockOf(1)).toBe(120);
    expect(await stockOf(6)).toBe(60);
    expect((await call('patch', `/orders/${o.id}/cancel`, priya)).status).toBe(400); // twice does not restock twice
    expect(await stockOf(1)).toBe(120);
    expect((await call('patch', '/orders/1/cancel', priya)).status).toBe(400); // seed order 1 is delivered
  });
  test('only the owner (or staff) can cancel', async () => {
    const o = (await order(priya, [line(1, 1)])).body.order;
    expect((await call('patch', `/orders/${o.id}/cancel`, aarav)).status).toBe(404);
    expect((await call('patch', `/orders/${o.id}/cancel`, rao)).status).toBe(403);
    expect((await call('patch', `/orders/${o.id}/cancel`, pharma)).status).toBe(200);
  });
});

describe('pharmacist: fulfilment and order list', () => {
  test('lists every patient’s orders with search and status filter', async () => {
    const all = await call('get', '/pharmacy/orders?limit=50', pharma);
    expect(all.status).toBe(200);
    expect(all.body.pagination.total).toBe(4);
    expect(new Set(all.body.data.map((o) => o.patient.name)).size).toBeGreaterThan(1);
    expect((await call('get', '/pharmacy/orders?status=PENDING', pharma)).body.data.map((o) => o.id)).toEqual([2]);
    expect((await call('get', '/pharmacy/orders?q=priya', pharma)).body.data.every((o) => o.patient.name === 'Priya Patel')).toBe(true);
    expect((await call('get', '/pharmacy/orders?q=%232', admin)).body.data.map((o) => o.id)).toEqual([2]);
  });
  test('only pharmacy staff and admins may use the pharmacy endpoints', async () => {
    for (const t of [priya, rao]) {
      expect((await call('get', '/pharmacy/orders', t)).status).toBe(403);
      expect((await call('get', '/pharmacy/dashboard', t)).status).toBe(403);
      expect((await call('patch', '/pharmacy/orders/2/fulfil', t)).status).toBe(403);
    }
    expect((await call('get', '/pharmacy/orders')).status).toBe(401);
  });
  test('fulfilling moves PENDING to DELIVERED exactly once', async () => {
    const o = (await order(priya, [line(1, 1)])).body.order;
    const done = await call('patch', `/pharmacy/orders/${o.id}/fulfil`, pharma);
    expect(done.status).toBe(200);
    expect(done.body.order.status).toBe('DELIVERED');
    expect((await call('patch', `/pharmacy/orders/${o.id}/fulfil`, pharma)).status).toBe(409);
    expect((await call('patch', '/pharmacy/orders/4/fulfil', pharma)).status).toBe(409); // cancelled in the seed
    expect((await call('patch', '/pharmacy/orders/99999/fulfil', pharma)).status).toBe(404);
    // a delivered order can no longer be cancelled (and stock is not returned)
    expect((await call('patch', `/orders/${o.id}/cancel`, priya)).status).toBe(400);
  });
});

describe('medicine management (pharmacist/admin)', () => {
  const newMed = (over = {}) => ({ name: 'Jest Syrup', category: 'Test', description: 'for tests', price: 42.5, stock: 20, expiryDate: '2030-01-01', ...over });

  test('create, read back through the catalogue', async () => {
    const res = await call('post', '/medicines', pharma).send(newMed());
    expect(res.status).toBe(201);
    expect(res.body.medicine).toEqual(expect.objectContaining({ name: 'Jest Syrup', price: 42.5, stock: 20, stockStatus: 'IN_STOCK', orderable: true }));
    expect((await call('get', '/medicines?q=jest syrup', priya)).body.data).toHaveLength(1);
  });
  test('duplicate names (any case) are 409', async () => {
    await call('post', '/medicines', pharma).send(newMed());
    expect((await call('post', '/medicines', admin).send(newMed({ name: 'jest SYRUP' }))).status).toBe(409);
  });
  test('validation: negative price/stock, bad dates, missing fields, past expiry on create', async () => {
    for (const bad of [{ price: -1 }, { stock: -5 }, { stock: 1.5 }, { name: '' }, { category: '' }, { expiryDate: '2030-13-45' }, { price: 'abc' }]) {
      expect((await call('post', '/medicines', pharma).send(newMed(bad))).status).toBe(400);
    }
    const past = await call('post', '/medicines', pharma).send(newMed({ expiryDate: '2020-01-01' }));
    expect(past.status).toBe(400);
    expect(past.body.errors[0].field).toBe('expiryDate');
  });
  test('patients and doctors cannot change the catalogue (403)', async () => {
    for (const t of [priya, rao]) {
      expect((await call('post', '/medicines', t).send(newMed())).status).toBe(403);
      expect((await call('put', '/medicines/1', t).send({ ...newMed(), isActive: true })).status).toBe(403);
      expect((await call('delete', '/medicines/1', t)).status).toBe(403);
      expect((await call('post', '/medicines/1/restock', t).send({ quantity: 5 })).status).toBe(403);
    }
  });
  test('update, restock and soft-delete', async () => {
    const id = (await call('post', '/medicines', pharma).send(newMed())).body.medicine.id;
    const up = await call('put', `/medicines/${id}`, pharma).send({ ...newMed({ price: 55, stock: 5 }), isActive: true });
    expect(up.body.medicine).toEqual(expect.objectContaining({ price: 55, stock: 5, stockStatus: 'LOW_STOCK' }));
    expect((await call('post', `/medicines/${id}/restock`, pharma).send({ quantity: 30 })).body.medicine.stock).toBe(35);
    expect((await call('post', `/medicines/${id}/restock`, pharma).send({ quantity: 0 })).status).toBe(400);
    expect((await call('post', '/medicines/99999/restock', pharma).send({ quantity: 1 })).status).toBe(404);

    expect((await call('delete', `/medicines/${id}`, pharma)).status).toBe(204);
    expect((await call('get', '/medicines?q=jest syrup', priya)).body.data).toHaveLength(0);
    expect((await call('get', '/medicines?q=jest syrup&includeInactive=true', pharma)).body.data[0].isActive).toBe(false);
    expect((await order(priya, [line(id, 1)])).status).toBe(400); // cannot be ordered any more
    expect((await call('delete', `/medicines/${id}`, pharma)).status).toBe(404);
    // reactivate through an update
    expect((await call('put', `/medicines/${id}`, pharma).send({ ...newMed(), isActive: true })).body.medicine.isActive).toBe(true);
  });
  test('a medicine used by a prescription is soft-deleted, so history stays intact', async () => {
    expect((await call('delete', '/medicines/1', pharma)).status).toBe(204);
    expect((await db.query('SELECT COUNT(*) AS n FROM prescription_items WHERE medicine_id = 1')).rows[0].n).toBeGreaterThan(0);
    const rx = (await call('get', '/prescriptions/1', priya)).body.prescription;
    expect(rx.items.some((i) => i.medicine.id === 1 && i.medicine.orderable === false)).toBe(true);
  });
  test('the ids filter fetches specific medicines (used by the cart)', async () => {
    const res = await call('get', '/medicines?ids=1,2,3', priya);
    expect(res.body.data.map((m) => m.id)).toEqual([3, 2, 1]); // sorted by name: Azithromycin, Cetirizine, Paracetamol
    expect((await call('get', '/medicines?ids=abc', priya)).status).toBe(400);
  });
});

describe('GET /pharmacy/dashboard', () => {
  test('shows live counts, alerts and pending orders', async () => {
    const res = await call('get', '/pharmacy/dashboard', pharma);
    expect(res.status).toBe(200);
    expect(res.body.kpis).toEqual(expect.objectContaining({ activeMedicines: 18, lowStock: 2, outOfStock: 1, expired: 1, pendingOrders: 1 }));
    expect(res.body.stockAlerts[0].stockStatus).toBe('OUT_OF_STOCK'); // worst first
    expect(res.body.stockAlerts.every((m) => m.stock < 10)).toBe(true);
    expect(res.body.expiredMedicines.map((m) => m.name)).toEqual(['Domperidone 10mg']);
    expect(res.body.pendingOrders.map((o) => o.id)).toEqual([2]);
  });
  test('changes when the stock changes', async () => {
    await call('post', '/medicines/3/restock', pharma).send({ quantity: 50 }); // Azithromycin back in stock
    const k = (await call('get', '/pharmacy/dashboard', admin)).body.kpis;
    expect(k.outOfStock).toBe(0);
  });
  test('placing an order shows up as pending', async () => {
    await order(priya, [line(1, 1)]);
    expect((await call('get', '/pharmacy/dashboard', pharma)).body.kpis.pendingOrders).toBe(2);
  });
});
