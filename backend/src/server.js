'use strict';
const env = require('./config/env');
const app = require('./app');
const db = require('./config/db');

async function start() {
  // Fail fast if the database is unreachable instead of serving broken requests.
  try {
    await db.query('SELECT 1');
  } catch (err) {
    console.error(`Cannot connect to PostgreSQL (${err.message}).`);
    console.error('Check DATABASE_URL in backend/.env (host, port, user, password, database name).');
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    console.log(`MediCare API listening on http://localhost:${env.PORT}/api/v1  [${env.NODE_ENV}]`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
