'use strict';
const db = require('../config/db');

const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

async function listTests({ q, limit, offset }) {
  const params = [];
  const where = ['t.is_active'];
  if (q) { params.push(`%${escapeLike(q)}%`); where.push(`(t.name ILIKE $${params.length} OR t.description ILIKE $${params.length})`); }
  const whereSql = where.join(' AND ');
  const count = await db.query(`SELECT COUNT(*) AS total FROM lab_tests t WHERE ${whereSql}`, params);
  const page = [...params, limit, offset];
  const { rows } = await db.query(
    `SELECT t.id, t.name, t.description, t.price, t.turnaround_hours FROM lab_tests t
     WHERE ${whereSql} ORDER BY t.name LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
  return { rows, total: count.rows[0].total };
}

async function findTest(id) {
  const { rows } = await db.query('SELECT id, name, price, turnaround_hours FROM lab_tests WHERE id = $1 AND is_active', [id]);
  return rows[0] || null;
}

const BASE = `
  SELECT b.id, b.booking_date, b.status, b.report_path, b.created_at, b.updated_at,
         t.id AS test_id, t.name AS test_name, t.price, t.turnaround_hours,
         p.id AS patient_id, pu.name AS patient_name,
         d.id AS doctor_id, du.name AS doctor_name
  FROM lab_bookings b
  JOIN lab_tests t ON t.id = b.lab_test_id
  JOIN patients p ON p.id = b.patient_id JOIN users pu ON pu.id = p.user_id
  LEFT JOIN doctors d ON d.id = b.ordered_by_doctor_id LEFT JOIN users du ON du.id = d.user_id`;

function scopeSql(scope, params) {
  if (scope.patientId) { params.push(scope.patientId); return `b.patient_id = $${params.length}`; }
  if (scope.doctorId) { params.push(scope.doctorId); return `b.ordered_by_doctor_id = $${params.length}`; }
  return 'TRUE';
}

async function findScoped(id, scope, client = db) {
  const params = [id];
  const { rows } = await client.query(`${BASE} WHERE b.id = $1 AND ${scopeSql(scope, params)}`, params);
  return rows[0] || null;
}

async function lock(client, id) {
  const { rows } = await client.query('SELECT id, status FROM lab_bookings WHERE id = $1 FOR UPDATE', [id]);
  return rows[0] || null;
}

async function list(scope, { status, q, limit, offset }) {
  const params = [];
  const where = [scopeSql(scope, params)];
  if (status) { params.push(status); where.push(`b.status = $${params.length}`); }
  if (q) { params.push(`%${escapeLike(q)}%`); where.push(`(t.name ILIKE $${params.length} OR pu.name ILIKE $${params.length})`); }
  const whereSql = where.join(' AND ');
  const count = await db.query(
    `SELECT COUNT(*) AS total FROM lab_bookings b JOIN lab_tests t ON t.id = b.lab_test_id
     JOIN patients p ON p.id = b.patient_id JOIN users pu ON pu.id = p.user_id WHERE ${whereSql}`, params);
  const page = [...params, limit, offset];
  const { rows } = await db.query(
    `${BASE} WHERE ${whereSql} ORDER BY b.booking_date DESC, b.id DESC LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
  return { rows, total: count.rows[0].total };
}

async function duplicateExists(patientId, testId, date) {
  const { rows } = await db.query(
    `SELECT 1 FROM lab_bookings WHERE patient_id = $1 AND lab_test_id = $2 AND booking_date = $3 AND status = 'BOOKED'`,
    [patientId, testId, date]);
  return rows.length > 0;
}

async function insert({ patientId, testId, doctorId, date }) {
  const { rows } = await db.query(
    `INSERT INTO lab_bookings (patient_id, lab_test_id, ordered_by_doctor_id, booking_date) VALUES ($1, $2, $3, $4) RETURNING id`,
    [patientId, testId, doctorId, date]);
  return rows[0].id;
}

async function setStatus(client, id, status, reportPath) {
  await client.query('UPDATE lab_bookings SET status = $1, report_path = COALESCE($2, report_path) WHERE id = $3', [status, reportPath, id]);
}

module.exports = { listTests, findTest, findScoped, lock, list, duplicateExists, insert, setStatus };
