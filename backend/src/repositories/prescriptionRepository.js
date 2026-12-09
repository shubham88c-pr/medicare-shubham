'use strict';
const db = require('../config/db');

const BASE = `
  SELECT rx.id, rx.appointment_id, rx.notes, rx.created_at, rx.updated_at,
         a.appointment_date, a.slot_time, a.reason,
         d.id AS doctor_id, du.name AS doctor_name, d.specialization, d.qualifications,
         p.id AS patient_id, pu.name AS patient_name, p.age, p.gender, p.blood_group, p.allergies,
         (SELECT COUNT(*) FROM prescription_items i WHERE i.prescription_id = rx.id) AS item_count
  FROM prescriptions rx
  JOIN appointments a ON a.id = rx.appointment_id
  JOIN doctors d ON d.id = rx.doctor_id JOIN users du ON du.id = d.user_id
  JOIN patients p ON p.id = rx.patient_id JOIN users pu ON pu.id = p.user_id`;

function scopeSql(scope, params) {
  if (scope.patientId) { params.push(scope.patientId); return `rx.patient_id = $${params.length}`; }
  if (scope.doctorId) { params.push(scope.doctorId); return `rx.doctor_id = $${params.length}`; }
  return 'TRUE';
}

async function findScoped(id, scope, client = db) {
  const params = [id];
  const { rows } = await client.query(`${BASE} WHERE rx.id = $1 AND ${scopeSql(scope, params)}`, params);
  return rows[0] || null;
}

/** Lock the prescription row (inside a transaction) if it is in scope. */
async function lockScoped(client, id, scope) {
  const params = [id];
  const { rows } = await client.query(
    `SELECT rx.id FROM prescriptions rx WHERE rx.id = $1 AND ${scopeSql(scope, params)} FOR UPDATE`, params);
  return rows[0] || null;
}

async function list(scope, { q, limit, offset }) {
  const params = [];
  const where = [scopeSql(scope, params)];
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    const n = params.length;
    where.push(`(du.name ILIKE $${n} OR pu.name ILIKE $${n} OR a.reason ILIKE $${n}
      OR EXISTS (SELECT 1 FROM prescription_items i JOIN medicines m ON m.id = i.medicine_id
                 WHERE i.prescription_id = rx.id AND m.name ILIKE $${n}))`);
  }
  const whereSql = where.join(' AND ');
  const count = await db.query(
    `SELECT COUNT(*) AS total FROM prescriptions rx
     JOIN appointments a ON a.id = rx.appointment_id
     JOIN doctors d ON d.id = rx.doctor_id JOIN users du ON du.id = d.user_id
     JOIN patients p ON p.id = rx.patient_id JOIN users pu ON pu.id = p.user_id
     WHERE ${whereSql}`, params);
  const page = [...params, limit, offset];
  const { rows } = await db.query(
    `${BASE} WHERE ${whereSql} ORDER BY rx.created_at DESC, rx.id DESC LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
  return { rows, total: count.rows[0].total };
}

async function items(prescriptionId, client = db) {
  const { rows } = await client.query(
    `SELECT i.id, i.medicine_id, i.dose, i.frequency, i.duration, i.quantity,
            m.name, m.category, m.description, m.price, m.stock, m.expiry_date, m.is_active
     FROM prescription_items i JOIN medicines m ON m.id = i.medicine_id
     WHERE i.prescription_id = $1 ORDER BY i.id`, [prescriptionId]);
  return rows;
}

async function insert(client, { appointmentId, doctorId, patientId, notes }) {
  const { rows } = await client.query(
    `INSERT INTO prescriptions (appointment_id, doctor_id, patient_id, notes)
     VALUES ($1, $2, $3, $4) RETURNING id`, [appointmentId, doctorId, patientId, notes]);
  return rows[0].id;
}

async function insertItems(client, prescriptionId, list_) {
  for (const it of list_) {
    await client.query(
      `INSERT INTO prescription_items (prescription_id, medicine_id, dose, frequency, duration, quantity)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [prescriptionId, it.medicineId, it.dose, it.frequency, it.duration, it.quantity]);
  }
}

async function replaceItems(client, prescriptionId, notes, list_) {
  await client.query('UPDATE prescriptions SET notes = $1 WHERE id = $2', [notes, prescriptionId]);
  await client.query('DELETE FROM prescription_items WHERE prescription_id = $1', [prescriptionId]);
  await insertItems(client, prescriptionId, list_);
}

module.exports = { findScoped, lockScoped, list, items, insert, insertItems, replaceItems };
