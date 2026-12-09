'use strict';
// Numbers and lists for the patient dashboard. Everything is filtered by the patient id
// that the service looked up from the JWT.
const db = require('../config/db');
const env = require('../config/env');

async function counts(patientId, now) {
  const { rows } = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM appointments
         WHERE patient_id = $1 AND status = 'CONFIRMED'
           AND (appointment_date, slot_time) >= ($2::date, $3::time)) AS upcoming,
       (SELECT COUNT(*) FROM prescriptions
         WHERE patient_id = $1 AND created_at >= now() - interval '30 days') AS active_prescriptions,
       (SELECT COUNT(*) FROM lab_bookings
         WHERE patient_id = $1 AND status = 'REPORT_READY') AS lab_reports_ready,
       (SELECT COALESCE(SUM(total_amount), 0) FROM orders
         WHERE patient_id = $1 AND status <> 'CANCELLED'
           AND date_trunc('month', created_at AT TIME ZONE $4) = date_trunc('month', now() AT TIME ZONE $4)) AS medicine_spend`,
    [patientId, now.date, now.time, env.APP_TIMEZONE]);
  return rows[0];
}

async function readyReports(patientId, limit) {
  const { rows } = await db.query(
    `SELECT lb.id, lt.name FROM lab_bookings lb JOIN lab_tests lt ON lt.id = lb.lab_test_id
     WHERE lb.patient_id = $1 AND lb.status = 'REPORT_READY'
     ORDER BY lb.updated_at DESC, lb.id DESC LIMIT $2`, [patientId, limit]);
  return rows;
}

async function pendingOrders(patientId, limit) {
  const { rows } = await db.query(
    `SELECT id FROM orders WHERE patient_id = $1 AND status = 'PENDING' ORDER BY created_at DESC LIMIT $2`,
    [patientId, limit]);
  return rows;
}

module.exports = { counts, readyReports, pendingOrders };
