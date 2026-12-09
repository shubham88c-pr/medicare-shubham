'use strict';
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const repo = require('../repositories/orderRepository');
const rxRepo = require('../repositories/prescriptionRepository');
const profiles = require('../repositories/profileRepository');
const { nowInClinic } = require('../utils/dates');

const cents = (n) => Math.round(Number(n) * 100);

const summary = (o) => ({
  id: o.id,
  status: o.status,
  total: o.total_amount,
  itemCount: o.item_count,
  prescriptionId: o.prescription_id,
  createdAt: o.created_at,
  updatedAt: o.updated_at,
  patient: { id: o.patient_id, name: o.patient_name },
});

async function detail(row, client) {
  const items = await repo.items(row.id, client);
  return {
    ...summary(row),
    items: items.map((i) => ({
      id: i.id, medicineId: i.medicine_id, name: i.name, category: i.category,
      quantity: i.quantity, unitPrice: i.unit_price, lineTotal: cents(i.unit_price) * i.quantity / 100,
    })),
  };
}

async function patientScope(user) {
  const patientId = await profiles.patientIdForUser(user.id);
  if (!patientId) throw AppError.forbidden('No patient profile found for this account');
  return { patientId };
}

/** Patients see their own orders; pharmacists and admins see every order. */
async function scopeFor(user) {
  return user.role === 'PATIENT' ? patientScope(user) : {};
}

/**
 * Place an order. Everything happens in ONE transaction:
 *   1. lock the medicine rows (FOR UPDATE, in id order)
 *   2. check each one against the locked, current numbers: exists, active, not expired, enough stock
 *   3. subtract the stock, write the order and its lines
 * If any check fails, nothing is written (rollback). Two people ordering the last units at the same
 * moment are serialised by the row locks, so the second one sees the reduced stock and is refused.
 * Prices are read from the database here; any price sent by the client is ignored.
 */
async function place(user, { items, prescriptionId }) {
  const { patientId } = await patientScope(user);

  if (prescriptionId) {
    // a prescription can only be linked to the order by the patient it was written for
    const rx = await rxRepo.findScoped(prescriptionId, { patientId });
    if (!rx) throw AppError.notFound('Prescription not found');
  }

  const today = nowInClinic().date;
  const orderId = await withTransaction(async (client) => {
    const locked = await repo.lockMedicines(client, items.map((i) => i.medicineId));
    const byId = new Map(locked.map((m) => [m.id, m]));

    const problems = [];
    items.forEach((line, index) => {
      const m = byId.get(line.medicineId);
      const field = `items.${index}.quantity`;
      if (!m || !m.is_active) problems.push({ field, message: 'This medicine is no longer available' });
      else if (m.expiry_date < today) problems.push({ field, message: `${m.name} has expired and cannot be ordered` });
      else if (m.stock === 0) problems.push({ field, message: `${m.name} is out of stock` });
      else if (line.quantity > m.stock) problems.push({ field, message: `Only ${m.stock} left in stock for ${m.name}` });
    });
    if (problems.length) throw AppError.badRequest(problems[0].message, problems);

    let totalCents = 0;
    for (const line of items) totalCents += cents(byId.get(line.medicineId).price) * line.quantity;

    const id = await repo.insertOrder(client, { patientId, prescriptionId: prescriptionId || null, total: totalCents / 100 });
    for (const line of items) {
      const m = byId.get(line.medicineId);
      if (!(await repo.takeStock(client, m.id, line.quantity))) {
        throw AppError.badRequest(`Only ${m.stock} left in stock for ${m.name}`);
      }
      await repo.insertItem(client, { orderId: id, medicineId: m.id, quantity: line.quantity, unitPrice: m.price });
    }
    return id;
  });
  return detail(await repo.findScoped(orderId, { patientId }));
}

async function list(user, { status, q, page = 1, limit = 10 }) {
  const scope = await scopeFor(user);
  const { rows, total } = await repo.list(scope, { status, q, limit, offset: (page - 1) * limit });
  return {
    data: rows.map(summary),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

async function getOne(user, id) {
  const row = await repo.findScoped(id, await scopeFor(user));
  if (!row) throw AppError.notFound('Order not found');
  return detail(row);
}

/** Pending -> Cancelled, returning the stock. A delivered order cannot be cancelled. */
async function cancel(user, id) {
  const scope = await scopeFor(user);
  await withTransaction(async (client) => {
    const order = await repo.lockScoped(client, id, scope);
    if (!order) throw AppError.notFound('Order not found');
    if (order.status === 'DELIVERED') throw AppError.badRequest('A delivered order cannot be cancelled');
    if (order.status === 'CANCELLED') throw AppError.badRequest('This order is already cancelled');

    const lines = await repo.items(id, client);
    // same id order as when placing, to stay deadlock-free
    for (const line of [...lines].sort((a, b) => a.medicine_id - b.medicine_id)) {
      await repo.returnStock(client, line.medicine_id, line.quantity);
    }
    await repo.setStatus(client, id, 'CANCELLED');
  });
  return getOne(user, id);
}

/** Pharmacist (or admin) hands the order over: Pending -> Delivered. */
async function fulfil(user, id) {
  await withTransaction(async (client) => {
    const order = await repo.lockScoped(client, id, {});
    if (!order) throw AppError.notFound('Order not found');
    if (order.status !== 'PENDING') {
      throw AppError.conflict(`This order is already ${order.status.toLowerCase()} and cannot be fulfilled`);
    }
    await repo.setStatus(client, id, 'DELIVERED');
  });
  return getOne(user, id);
}

module.exports = { place, list, getOne, cancel, fulfil };
