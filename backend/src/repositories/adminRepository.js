'use strict';
// Admin-only SQL: dashboard numbers, user management and exports.
const db = require('../config/db');

const like = (s) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

async function kpis(today) {
  const { rows } = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM patients p JOIN users u ON u.id = p.user_id WHERE u.is_active) AS patients,
       (SELECT COUNT(*) FROM patients p JOIN users u ON u.id = p.user_id WHERE u.created_at >= now() - interval '7 days') AS new_patients_week,
       (SELECT COUNT(*) FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.is_available AND u.is_active) AS doctors,
       (SELECT COUNT(DISTINCT d.specialization) FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.is_available AND u.is_active) AS departments,
       (SELECT COUNT(*) FROM appointments WHERE appointment_date = $1::date AND status <> 'CANCELLED') AS today_appointments,
       (SELECT COUNT(*) FROM appointments WHERE status <> 'CANCELLED') AS total_appointments,
       (SELECT COALESCE(SUM(fee), 0) FROM appointments WHERE status = 'COMPLETED') AS consultation_total,
       (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status = 'DELIVERED') AS medicine_total,
       (SELECT COALESCE(SUM(fee), 0) FROM appointments WHERE status = 'COMPLETED'
          AND date_trunc('month', appointment_date) = date_trunc('month', $1::date)) AS consultation_month,
       (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status = 'DELIVERED'
          AND date_trunc('month', updated_at) = date_trunc('month', $1::date)) AS medicine_month`, [today]);
  return rows[0];
}

async function appointmentsLastDays(today, days) {
  const { rows } = await db.query(
    `SELECT d::date AS date,
            COUNT(a.id) FILTER (WHERE a.status <> 'CANCELLED') AS count
     FROM generate_series($1::date - ($2::int - 1), $1::date, interval '1 day') AS d
     LEFT JOIN appointments a ON a.appointment_date = d::date
     GROUP BY d ORDER BY d`, [today, days]);
  return rows;
}

async function patientsByDepartment() {
  const { rows } = await db.query(
    `SELECT d.specialization AS department, COUNT(DISTINCT a.patient_id) AS patients
     FROM appointments a JOIN doctors d ON d.id = a.doctor_id
     WHERE a.status <> 'CANCELLED'
     GROUP BY d.specialization ORDER BY patients DESC, department`);
  return rows;
}

async function revenueLastDays(today, days) {
  const { rows } = await db.query(
    `SELECT d::date AS date,
            COALESCE((SELECT SUM(fee) FROM appointments WHERE status = 'COMPLETED' AND appointment_date = d::date), 0) AS consultations,
            COALESCE((SELECT SUM(total_amount) FROM orders WHERE status = 'DELIVERED' AND updated_at::date = d::date), 0) AS medicines
     FROM generate_series($1::date - ($2::int - 1), $1::date, interval '1 day') AS d ORDER BY d`, [today, days]);
  return rows;
}

async function recentRegistrations(limit) {
  const { rows } = await db.query(
    'SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC, id DESC LIMIT $1', [limit]);
  return rows;
}

async function latestAppointments(limit) {
  const { rows } = await db.query(
    `SELECT a.id, a.appointment_date, a.slot_time, a.status, pu.name AS patient_name, du.name AS doctor_name, d.specialization
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
     JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
     ORDER BY a.created_at DESC, a.id DESC LIMIT $1`, [limit]);
  return rows;
}

const USER_SELECT = `
  SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.created_at,
         d.id AS doctor_id, d.specialization, d.qualifications, d.experience_years, d.consultation_fee, d.bio, d.timings, d.is_available, d.rating,
         p.id AS patient_id, p.age, p.gender, p.blood_group, p.address, p.allergies, p.emergency_contact
  FROM users u
  LEFT JOIN doctors d ON d.user_id = u.id
  LEFT JOIN patients p ON p.user_id = u.id`;

async function listUsers({ role, q, active, limit, offset }) {
  const params = [];
  const where = [];
  if (role) { params.push(role); where.push(`u.role = $${params.length}`); }
  if (active !== undefined) { params.push(active); where.push(`u.is_active = $${params.length}`); }
  if (q) {
    params.push(like(q));
    const n = params.length;
    where.push(`(u.name ILIKE $${n} OR u.email ILIKE $${n} OR u.phone ILIKE $${n} OR d.specialization ILIKE $${n})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const count = await db.query(
    `SELECT COUNT(*) AS total FROM users u LEFT JOIN doctors d ON d.user_id = u.id ${whereSql}`, params);
  const page = [...params, limit, offset];
  const { rows } = await db.query(
    `${USER_SELECT} ${whereSql} ORDER BY u.created_at DESC, u.id DESC LIMIT $${page.length - 1} OFFSET $${page.length}`, page);
  return { rows, total: count.rows[0].total };
}

async function findUser(id, client = db) {
  const { rows } = await client.query(`${USER_SELECT} WHERE u.id = $1`, [id]);
  return rows[0] || null;
}

async function insertUser(client, { name, email, passwordHash, phone, role }) {
  const { rows } = await client.query(
    'INSERT INTO users (name, email, password_hash, phone, role) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [name, email, passwordHash, phone, role]);
  return rows[0].id;
}

async function insertDoctor(client, userId, d) {
  await client.query(
    `INSERT INTO doctors (user_id, specialization, qualifications, experience_years, consultation_fee, bio, timings)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, d.specialization, d.qualifications, d.experienceYears, d.consultationFee, d.bio, JSON.stringify(d.timings)]);
}

async function insertPatient(client, userId, p) {
  await client.query(
    `INSERT INTO patients (user_id, age, gender, blood_group, address, allergies, emergency_contact)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, p.age, p.gender, p.bloodGroup, p.address, p.allergies, p.emergencyContact]);
}

async function updateUserBasics(client, userId, { name, phone }) {
  await client.query('UPDATE users SET name = $1, phone = $2 WHERE id = $3', [name, phone, userId]);
}

async function updateDoctor(client, userId, d) {
  const { rowCount } = await client.query(
    `UPDATE doctors SET specialization = $1, qualifications = $2, experience_years = $3,
            consultation_fee = $4, bio = $5, timings = COALESCE($6::jsonb, timings) WHERE user_id = $7`,
    [d.specialization, d.qualifications, d.experienceYears, d.consultationFee, d.bio,
      d.timings ? JSON.stringify(d.timings) : null, userId]);
  return rowCount === 1;
}

async function updatePatient(client, userId, p) {
  const { rowCount } = await client.query(
    `UPDATE patients SET age = $1, gender = $2, blood_group = $3, address = $4, allergies = $5, emergency_contact = $6
     WHERE user_id = $7`,
    [p.age, p.gender, p.bloodGroup, p.address, p.allergies, p.emergencyContact, userId]);
  return rowCount === 1;
}

async function setActive(client, userId, active) {
  await client.query('UPDATE users SET is_active = $1 WHERE id = $2', [active, userId]);
  await client.query('UPDATE doctors SET is_available = $1 WHERE user_id = $2', [active, userId]);
}

async function upcomingConfirmedForDoctorUser(userId, today) {
  const { rows } = await db.query(
    `SELECT COUNT(*) AS n FROM appointments a JOIN doctors d ON d.id = a.doctor_id
     WHERE d.user_id = $1 AND a.status = 'CONFIRMED' AND a.appointment_date >= $2::date`, [userId, today]);
  return rows[0].n;
}

async function search(q) {
  const k = like(q);
  const [users, appts, meds, orders, rx] = await Promise.all([
    db.query(`SELECT id, name, email, role FROM users WHERE name ILIKE $1 OR email ILIKE $1 ORDER BY name LIMIT 5`, [k]),
    db.query(
      `SELECT a.id, a.appointment_date, a.status, pu.name AS patient_name, du.name AS doctor_name
       FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
       JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
       WHERE pu.name ILIKE $1 OR du.name ILIKE $1 OR a.reason ILIKE $1
       ORDER BY a.appointment_date DESC LIMIT 5`, [k]),
    db.query('SELECT id, name, category, stock FROM medicines WHERE name ILIKE $1 OR category ILIKE $1 ORDER BY name LIMIT 5', [k]),
    db.query(
      `SELECT o.id, o.status, o.total_amount, pu.name AS patient_name FROM orders o
       JOIN patients p ON p.id = o.patient_id JOIN users pu ON pu.id = p.user_id
       WHERE pu.name ILIKE $1 OR o.id::text = $2 ORDER BY o.id DESC LIMIT 5`, [k, q.replace(/^#/, '')]),
    db.query(
      `SELECT rx.id, pu.name AS patient_name, du.name AS doctor_name FROM prescriptions rx
       JOIN patients p ON p.id = rx.patient_id JOIN users pu ON pu.id = p.user_id
       JOIN doctors d ON d.id = rx.doctor_id JOIN users du ON du.id = d.user_id
       WHERE pu.name ILIKE $1 OR du.name ILIKE $1 ORDER BY rx.id DESC LIMIT 5`, [k]),
  ]);
  return { users: users.rows, appointments: appts.rows, medicines: meds.rows, orders: orders.rows, prescriptions: rx.rows };
}

const EXPORTS = {
  appointments: `SELECT a.id, a.appointment_date, a.slot_time, a.status, a.fee, a.reason, pu.name AS patient, du.name AS doctor, d.specialization
    FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
    JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id ORDER BY a.appointment_date DESC, a.slot_time DESC LIMIT 10000`,
  patients: `SELECT u.id, u.name, u.email, u.phone, p.age, p.gender, p.blood_group, u.is_active, u.created_at
    FROM patients p JOIN users u ON u.id = p.user_id ORDER BY u.id LIMIT 10000`,
  doctors: `SELECT u.id, u.name, u.email, u.phone, d.specialization, d.experience_years, d.consultation_fee, d.rating, d.is_available, u.is_active
    FROM doctors d JOIN users u ON u.id = d.user_id ORDER BY u.id LIMIT 10000`,
  orders: `SELECT o.id, o.status, o.total_amount, o.created_at, pu.name AS patient
    FROM orders o JOIN patients p ON p.id = o.patient_id JOIN users pu ON pu.id = p.user_id ORDER BY o.id DESC LIMIT 10000`,
  medicines: `SELECT id, name, category, price, stock, expiry_date, is_active FROM medicines ORDER BY name LIMIT 10000`,
};
async function exportRows(type) {
  const { rows } = await db.query(EXPORTS[type]);
  return rows;
}

module.exports = {
  kpis, appointmentsLastDays, patientsByDepartment, revenueLastDays, recentRegistrations, latestAppointments,
  listUsers, findUser, insertUser, insertDoctor, insertPatient, updateUserBasics, updateDoctor, updatePatient,
  setActive, upcomingConfirmedForDoctorUser, search, exportRows, EXPORT_TYPES: Object.keys(EXPORTS),
};
