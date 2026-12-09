'use strict';
// All SQL about doctors, their reviews and which of their slots are taken.
// Every value goes in through $n parameters; only fixed text is ever concatenated.
const db = require('../config/db');

const SORTS = {
  rating: 'd.rating DESC, d.experience_years DESC',
  fee_asc: 'd.consultation_fee ASC, d.rating DESC',
  fee_desc: 'd.consultation_fee DESC, d.rating DESC',
  experience: 'd.experience_years DESC, d.rating DESC',
};

const SELECT_DOCTOR = `
  SELECT d.id, u.name, d.specialization, d.qualifications, d.experience_years,
         d.consultation_fee, d.rating, d.bio, d.timings,
         (SELECT COUNT(*) FROM reviews r WHERE r.doctor_id = d.id) AS review_count
  FROM doctors d
  JOIN users u ON u.id = d.user_id`;

// R9: a deactivated doctor (profile or account) never shows up in search and cannot be booked.
const ACTIVE = 'd.is_available AND u.is_active';

/** Escape % and _ so a search for "50%" is not treated as a wildcard. */
const escapeLike = (s) => s.replace(/[\\%_]/g, '\\$&');

/** Specializations a symptom points to. An exact symptom wins over partial matches. */
async function specializationsForSymptom(text) {
  const exact = await db.query('SELECT DISTINCT specialization FROM symptom_map WHERE lower(symptom) = lower($1)', [text]);
  if (exact.rows.length) return exact.rows.map((r) => r.specialization);
  const partial = await db.query(
    'SELECT DISTINCT specialization FROM symptom_map WHERE symptom ILIKE $1', [`%${escapeLike(text)}%`]);
  return partial.rows.map((r) => r.specialization);
}

function buildWhere(filters, symptomSpecs) {
  const where = [ACTIVE];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };

  if (filters.q) {
    const like = `%${escapeLike(filters.q)}%`;
    // "Dr Rao" should still find "Dr. Ananya Rao", so also try the text without a leading "Dr"
    const bare = `%${escapeLike(filters.q.replace(/^dr\.?\s+/i, ''))}%`;
    params.push(like, bare, symptomSpecs);
    const n = params.length;
    where.push(`(u.name ILIKE $${n - 2} OR u.name ILIKE $${n - 1} OR d.specialization ILIKE $${n - 2} OR d.specialization = ANY($${n}))`);
  }
  if (filters.specialization) add('d.specialization = ?', filters.specialization);
  if (filters.minExperience !== undefined) add('d.experience_years >= ?', filters.minExperience);
  if (filters.minRating !== undefined) add('d.rating >= ?', filters.minRating);
  if (filters.minFee !== undefined) add('d.consultation_fee >= ?', filters.minFee);
  if (filters.maxFee !== undefined) add('d.consultation_fee <= ?', filters.maxFee);
  return { sql: where.join(' AND '), params };
}

/**
 * One page of doctors. `paginate: false` returns every match (used when the
 * availability filter has to be applied in code afterwards).
 */
async function search(filters, symptomSpecs, { limit, offset, paginate }) {
  const { sql, params } = buildWhere(filters, symptomSpecs);
  const order = SORTS[filters.sort] || SORTS.rating;
  const countRes = await db.query(
    `SELECT COUNT(*) AS total FROM doctors d JOIN users u ON u.id = d.user_id WHERE ${sql}`, params);

  let text = `${SELECT_DOCTOR} WHERE ${sql} ORDER BY ${order}, d.id`;
  const pageParams = [...params];
  if (paginate) {
    pageParams.push(limit, offset);
    text += ` LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`;
  }
  const { rows } = await db.query(text, pageParams);
  return { rows, total: countRes.rows[0].total };
}

async function findActiveById(id) {
  const { rows } = await db.query(`${SELECT_DOCTOR} WHERE d.id = $1 AND ${ACTIVE}`, [id]);
  return rows[0] || null;
}

async function listSpecializations() {
  const { rows } = await db.query(
    `SELECT d.specialization, COUNT(*) AS doctors
     FROM doctors d JOIN users u ON u.id = d.user_id
     WHERE ${ACTIVE}
     GROUP BY d.specialization ORDER BY d.specialization`);
  return rows;
}

async function recentReviews(doctorId, limit) {
  const { rows } = await db.query(
    `SELECT r.id, r.rating, r.comment, r.created_at, u.name AS patient_name
     FROM reviews r
     JOIN patients p ON p.id = r.patient_id
     JOIN users u ON u.id = p.user_id
     WHERE r.doctor_id = $1
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $2`, [doctorId, limit]);
  return rows;
}

/** Taken (non-cancelled) slots for several doctors in a date range. */
async function bookedSlots(doctorIds, fromDate, toDate) {
  if (!doctorIds.length) return [];
  const { rows } = await db.query(
    `SELECT id, doctor_id, appointment_date, slot_time
     FROM appointments
     WHERE doctor_id = ANY($1) AND appointment_date BETWEEN $2 AND $3 AND status <> 'CANCELLED'`,
    [doctorIds, fromDate, toDate]);
  return rows;
}

module.exports = { search, findActiveById, listSpecializations, recentReviews, bookedSlots, specializationsForSymptom };
