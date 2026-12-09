'use strict';
const { Pool, types } = require('pg');
const env = require('./env');

// --- Type parsers -----------------------------------------------------------
// pg returns some Postgres types in surprising shapes. Fix them once, here, so
// no controller ever has to think about it.
//   BIGINT  (20)   -> string by default  -> Number (our ids stay far below 2^53)
//   NUMERIC (1700) -> string by default  -> Number (prices/fees have 2 decimals)
//   DATE    (1082) -> JS Date (timezone-shifted!) -> keep as 'YYYY-MM-DD' string
//   TIME    (1083) -> keep as 'HH:MM:SS' string (already a string; explicit for clarity)
types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1083, (v) => v);

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  // Run every session in the clinic's timezone so CURRENT_DATE, date_trunc() and friends agree
  // with the dates the application computes (see utils/dates.js).
  options: `-c timezone=${env.APP_TIMEZONE}`,
});

// An idle client erroring must not crash the process.
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/** Run one parameterized query. NEVER build `text` by concatenating user input. */
const query = (text, params = []) => pool.query(text, params);

/**
 * Run `fn(client)` inside a transaction. Commits if it resolves, rolls back
 * (and rethrows) if it throws. Used for anything that must be all-or-nothing
 * (placing a pharmacy order, rescheduling, ...).
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('ROLLBACK failed:', rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

const close = () => pool.end();

module.exports = { pool, query, withTransaction, close };
