'use strict';
// SQL for appointments. Reads accept an "actor scope" so a patient only ever sees their own
// rows and a doctor only their own queue; admins see everything.
const db = require('../config/db');

const BASE = `
  SELECT a.id, a.appointment_date, a.slot_time, a.reason, a.status, a.fee, a.created_at,
         d.id AS doctor_id, du.name AS doctor_name, d.specialization, d.is_available AS doctor_active,
         p.id AS patient_id, pu.name AS patient_name, p.age, p.gender, p.blood_group, p.allergies,
         pr.id AS prescription_id,
         (SELECT rv.rating FROM reviews rv WHERE rv.appointment_id = a.id) AS review_rating
  FROM appointments a
  JOIN doctors  d  ON d.id  = a.doctor_id
  JOIN users    du ON du.id = d.user_id
  JOIN patients p  ON p.id  = a.patient_id
  JOIN users    pu ON pu.id = p.user_id
  LEFT JOIN prescriptions pr ON pr.appointment_id = a.id`;

/**
 * scope = { patientId } | { doctorId } | {} (admin). Adds the ownership condition.
 * Returns the SQL fragment and pushes its value into `params`.
 */
function scopeSql(scope, params) {
  if (scope.patientId) { params.push(scope.patientId); return `a.patient_id = $${params.length}`; }
  if (scope.doctorId) { params.push(scope.doctorId); return `a.doctor_id = $${params.length}`; }
  return 'TRUE';
}

async function findScoped(id, scope, client = db) {
  const params = [id];
  const { rows } = await client.query(`${BASE} WHERE a.id = $1 AND ${scopeSql(scope, params)}`, params);
  return rows[0] || null;
}

/** Same as findScoped but locks the row until the surrounding transaction ends. */
async function lockScoped(client, id, scope) {
  const params = [id];
  // FOR UPDATE cannot be used with the outer joins in BASE, so lock the bare row first
  const own = await client.query(
    `SELECT a.id FROM appointments a WHERE a.id = $1 AND ${scopeSql(scope, params)} FOR UPDATE`, params);
  if (!own.rows[0]) return null;
  return findScoped(id, {}, client);
}

/** "Upcoming" = still CONFIRMED and not yet in the past (clinic time). Adds its two params itself. */
function upcomingSql(now, params) {
  params.push(now.date, now.time);
  return `(a.status = 'CONFIRMED' AND (a.appointment_date, a.slot_time) >= ($${params.length - 1}::date, $${params.length}::time))`;
}

async function list(scope, { view, status, q, date, limit, offset, now }) {
  const params = [];
  const where = [scopeSql(scope, params)];
  if (view === 'upcoming') where.push(upcomingSql(now, params));
  if (view === 'past') where.push(`NOT ${upcomingSql(now, params)}`);
  if (date) { params.push(date); where.push(`a.appointment_date = $${params.length}`); }
  if (status) { params.push(status); where.push(`a.status = $${params.length}`); }
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(du.name ILIKE $${params.length} OR pu.name ILIKE $${params.length} OR a.reason ILIKE $${params.length} OR d.specialization ILIKE $${params.length})`);
  }
  const whereSql = where.join(' AND ');
  const order = view === 'upcoming' || date
    ? 'a.appointment_date ASC, a.slot_time ASC'
    : 'a.appointment_date DESC, a.slot_time DESC';

  const count = await db.query(
    `SELECT COUNT(*) AS total FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
     JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
     WHERE ${whereSql}`, params);
  const page = [...params, limit, offset];
  const { rows } = await db.query(
    `${BASE} WHERE ${whereSql} ORDER BY ${order}, a.id LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
  return { rows, total: count.rows[0].total };
}

async function insert(client, { patientId, doctorId, date, time, reason, fee }) {
  const { rows } = await client.query(
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, reason, fee)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [patientId, doctorId, date, time, reason, fee]);
  return rows[0].id;
}

async function setStatus(client, id, status) {
  await client.query('UPDATE appointments SET status = $1 WHERE id = $2', [status, id]);
}

async function move(client, id, date, time) {
  await client.query('UPDATE appointments SET appointment_date = $1, slot_time = $2 WHERE id = $3', [date, time, id]);
}

/** Numbers for the doctor's dashboard cards. */
async function doctorStats(doctorId, today) {
  const { rows } = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE appointment_date = $2::date AND status <> 'CANCELLED') AS today_total,
       COUNT(*) FILTER (WHERE appointment_date = $2::date AND status = 'CONFIRMED') AS today_pending,
       COUNT(*) FILTER (WHERE appointment_date = $2::date AND status = 'COMPLETED') AS today_completed,
       COUNT(*) FILTER (WHERE status = 'CONFIRMED' AND appointment_date > $2::date AND appointment_date <= $2::date + 7) AS next_week,
       COUNT(DISTINCT patient_id) FILTER (WHERE status = 'COMPLETED') AS patients_seen
     FROM appointments WHERE doctor_id = $1`, [doctorId, today]);
  const d = await db.query(
    `SELECT d.rating, (SELECT COUNT(*) FROM reviews r WHERE r.doctor_id = d.id) AS review_count FROM doctors d WHERE d.id = $1`, [doctorId]);
  return { ...rows[0], rating: Number(d.rows[0].rating), review_count: d.rows[0].review_count };
}

async function activePatientExists(patientId) {
  const { rows } = await db.query(
    'SELECT 1 FROM patients p JOIN users u ON u.id = p.user_id WHERE p.id = $1 AND u.is_active', [patientId]);
  return rows.length === 1;
}

module.exports = { doctorStats, activePatientExists, findScoped, lockScoped, list, insert, setStatus, move };
