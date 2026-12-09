'use strict';
// The only place that writes SQL about users. Every query is parameterized.
const db = require('../config/db');

const PUBLIC_COLUMNS = 'id, name, email, phone, role, is_active, created_at';

async function findByEmail(email) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [email]
  );
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function findWithHashById(id) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

/** Creates the user AND its empty patient profile. Role is hard-coded to PATIENT here. */
async function createPatient(client, { name, email, phone, passwordHash }) {
  const { rows } = await client.query(
    `INSERT INTO users (name, email, password_hash, phone, role)
     VALUES ($1, $2, $3, $4, 'PATIENT')
     RETURNING ${PUBLIC_COLUMNS}`,
    [name, email, passwordHash, phone]
  );
  await client.query('INSERT INTO patients (user_id) VALUES ($1)', [rows[0].id]);
  return rows[0];
}

async function updatePasswordHash(id, passwordHash) {
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, id]);
}

module.exports = { findByEmail, findById, findWithHashById, createPatient, updatePasswordHash };
