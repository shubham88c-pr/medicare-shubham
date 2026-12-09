'use strict';
// SQL for pharmacy orders. The stock-changing functions take a transaction `client`:
// they only make sense inside the transaction that also checks the stock.
const db = require('../config/db');

/**
 * Lock the medicine rows an order touches until the transaction ends.
 * They are always locked in id order, so two orders that share medicines can never wait on each other
 * in a circle (a deadlock).
 */
async function lockMedicines(client, ids) {
  const { rows } = await client.query(
    `SELECT id, name, price, stock, expiry_date, is_active
     FROM medicines WHERE id = ANY($1) ORDER BY id FOR UPDATE`, [ids]);
  return rows;
}

/** The WHERE stock >= qty guard is a second line of defence behind the check and the CHECK constraint. */
async function takeStock(client, medicineId, qty) {
  const { rowCount } = await client.query(
    'UPDATE medicines SET stock = stock - $1 WHERE id = $2 AND stock >= $1', [qty, medicineId]);
  return rowCount === 1;
}

async function returnStock(client, medicineId, qty) {
  await client.query('UPDATE medicines SET stock = stock + $1 WHERE id = $2', [qty, medicineId]);
}

async function insertOrder(client, { patientId, prescriptionId, total }) {
  const { rows } = await client.query(
    'INSERT INTO orders (patient_id, prescription_id, total_amount) VALUES ($1, $2, $3) RETURNING id',
    [patientId, prescriptionId, total]);
  return rows[0].id;
}

async function insertItem(client, { orderId, medicineId, quantity, unitPrice }) {
  await client.query(
    'INSERT INTO order_items (order_id, medicine_id, quantity, unit_price) VALUES ($1, $2, $3, $4)',
    [orderId, medicineId, quantity, unitPrice]);
}

const BASE = `
  SELECT o.id, o.status, o.total_amount, o.prescription_id, o.created_at, o.updated_at,
         p.id AS patient_id, pu.name AS patient_name,
         (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
  FROM orders o
  JOIN patients p ON p.id = o.patient_id
  JOIN users pu ON pu.id = p.user_id`;

function scopeSql(scope, params) {
  if (scope.patientId) { params.push(scope.patientId); return `o.patient_id = $${params.length}`; }
  return 'TRUE'; // pharmacy staff and admins
}

async function findScoped(id, scope, client = db) {
  const params = [id];
  const { rows } = await client.query(`${BASE} WHERE o.id = $1 AND ${scopeSql(scope, params)}`, params);
  return rows[0] || null;
}

async function lockScoped(client, id, scope) {
  const params = [id];
  const { rows } = await client.query(
    `SELECT o.id, o.status FROM orders o WHERE o.id = $1 AND ${scopeSql(scope, params)} FOR UPDATE`, params);
  return rows[0] || null;
}

async function items(orderId, client = db) {
  const { rows } = await client.query(
    `SELECT oi.id, oi.medicine_id, oi.quantity, oi.unit_price, m.name, m.category
     FROM order_items oi JOIN medicines m ON m.id = oi.medicine_id
     WHERE oi.order_id = $1 ORDER BY oi.id`, [orderId]);
  return rows;
}

async function list(scope, { status, q, limit, offset }) {
  const params = [];
  const where = [scopeSql(scope, params)];
  if (status) { params.push(status); where.push(`o.status = $${params.length}`); }
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(pu.name ILIKE $${params.length} OR o.id::text = $${params.length + 1})`);
    params.push(q.replace(/^#/, ''));
  }
  const whereSql = where.join(' AND ');
  const count = await db.query(
    `SELECT COUNT(*) AS total FROM orders o JOIN patients p ON p.id = o.patient_id JOIN users pu ON pu.id = p.user_id WHERE ${whereSql}`, params);
  const page = [...params, limit, offset];
  const { rows } = await db.query(
    `${BASE} WHERE ${whereSql} ORDER BY o.created_at DESC, o.id DESC LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
  return { rows, total: count.rows[0].total };
}

async function setStatus(client, id, status) {
  await client.query('UPDATE orders SET status = $1 WHERE id = $2', [status, id]);
}

module.exports = { lockMedicines, takeStock, returnStock, insertOrder, insertItem, findScoped, lockScoped, items, list, setStatus };
