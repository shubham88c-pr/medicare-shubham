'use strict';
// Maps a logged-in user (from the JWT) to their patient / doctor profile id.
// This is how "scope everything by the authenticated user" works: the client never sends these ids.
const db = require('../config/db');

async function patientIdForUser(userId) {
  const { rows } = await db.query('SELECT id FROM patients WHERE user_id = $1', [userId]);
  return rows[0] ? rows[0].id : null;
}

async function doctorIdForUser(userId) {
  const { rows } = await db.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
  return rows[0] ? rows[0].id : null;
}

module.exports = { patientIdForUser, doctorIdForUser };
