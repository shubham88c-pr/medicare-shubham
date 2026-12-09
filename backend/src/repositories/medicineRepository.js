'use strict';
const db = require('../config/db');
const { LOW_STOCK_THRESHOLD } = require('../config/constants');

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

const COLUMNS = `m.id, m.name, m.category, m.description, m.price, m.stock, m.expiry_date, m.is_active`;

/**
 * Medicine master list. `today` is the clinic's date, so "expired" does not depend on the server's timezone.
 * stockFilter: 'in' | 'low' | 'out' | 'expired'.
 */
async function list({ q, category, ids, stockFilter, includeInactive, today, limit, offset }) {
  const params = [];
  const where = [];
  if (!includeInactive) where.push('m.is_active');
  if (q) {
    params.push(`%${escapeLike(q)}%`);
    where.push(`(m.name ILIKE $${params.length} OR m.category ILIKE $${params.length})`);
  }
  if (ids) { params.push(ids); where.push(`m.id = ANY($${params.length})`); }
  if (category) { params.push(category); where.push(`m.category = $${params.length}`); }
  if (stockFilter === 'out') where.push('m.stock = 0');
  if (stockFilter === 'low') where.push(`m.stock > 0 AND m.stock < ${Number(LOW_STOCK_THRESHOLD)}`);
  if (stockFilter === 'in' || stockFilter === 'expired') {
    params.push(today);
    where.push(stockFilter === 'in'
      ? `m.stock >= ${Number(LOW_STOCK_THRESHOLD)} AND m.expiry_date >= $${params.length}::date`
      : `m.expiry_date < $${params.length}::date`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const count = await db.query(`SELECT COUNT(*) AS total FROM medicines m ${whereSql}`, params);
  const page = [...params, limit, offset];
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM medicines m ${whereSql}
     ORDER BY m.name ASC, m.id LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
  return { rows, total: count.rows[0].total };
}

async function categories() {
  const { rows } = await db.query('SELECT DISTINCT category FROM medicines WHERE is_active ORDER BY category');
  return rows.map((r) => r.category);
}

async function findByIds(ids, client = db) {
  if (!ids.length) return [];
  const { rows } = await client.query(`SELECT ${COLUMNS} FROM medicines m WHERE m.id = ANY($1)`, [ids]);
  return rows;
}

async function insert(client, m) {
  const { rows } = await client.query(
    `INSERT INTO medicines (name, category, description, price, stock, expiry_date)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [m.name, m.category, m.description, m.price, m.stock, m.expiryDate]);
  return rows[0].id;
}

async function update(client, id, m) {
  const { rowCount } = await client.query(
    `UPDATE medicines SET name = $1, category = $2, description = $3, price = $4,
            stock = $5, expiry_date = $6, is_active = $7 WHERE id = $8`,
    [m.name, m.category, m.description, m.price, m.stock, m.expiryDate, m.isActive, id]);
  return rowCount === 1;
}

/** Soft delete: old prescriptions and orders keep pointing at a real row. */
async function deactivate(id) {
  const { rowCount } = await db.query('UPDATE medicines SET is_active = FALSE WHERE id = $1 AND is_active', [id]);
  return rowCount === 1;
}

async function addStock(id, quantity) {
  const { rows } = await db.query(
    'UPDATE medicines SET stock = stock + $1 WHERE id = $2 AND is_active RETURNING id', [quantity, id]);
  return rows[0] || null;
}

async function findOne(id, client = db) {
  const { rows } = await client.query(`SELECT ${COLUMNS} FROM medicines m WHERE m.id = $1`, [id]);
  return rows[0] || null;
}

/** Numbers and short lists for the pharmacist dashboard. */
async function pharmacyOverview(today) {
  const { rows } = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE is_active) AS total,
       COUNT(*) FILTER (WHERE is_active AND stock > 0 AND stock < $1) AS low,
       COUNT(*) FILTER (WHERE is_active AND stock = 0) AS out,
       COUNT(*) FILTER (WHERE is_active AND expiry_date < $2::date) AS expired
     FROM medicines`, [LOW_STOCK_THRESHOLD, today]);
  const alerts = await db.query(
    `SELECT ${COLUMNS} FROM medicines m WHERE m.is_active AND m.stock < $1 ORDER BY m.stock ASC, m.name LIMIT 10`, [LOW_STOCK_THRESHOLD]);
  const expired = await db.query(
    `SELECT ${COLUMNS} FROM medicines m WHERE m.is_active AND m.expiry_date < $1::date ORDER BY m.expiry_date LIMIT 10`, [today]);
  return { counts: rows[0], alerts: alerts.rows, expired: expired.rows };
}

module.exports = { list, categories, findByIds, insert, update, deactivate, addStock, findOne, pharmacyOverview };
