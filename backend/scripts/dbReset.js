'use strict';
// Rebuilds a database from database/schema.sql + database/seed.sql using only Node,
// so you do not need psql installed.
//
//   npm run db:reset        -> the DATABASE_URL database
//   npm run db:reset:test   -> the TEST_DATABASE_URL database (medicare_test)
//
// If the target database does not exist yet, it is created first.
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Client } = require('pg');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const useTest = process.argv.includes('--test');
const url = useTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!url) {
  console.error(`${useTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL'} is missing in backend/.env`);
  process.exit(1);
}

const dbDir = path.join(__dirname, '..', '..', 'database');

// schema.sql and seed.sql are also meant for psql, so they contain psql-only
// lines such as "\set ON_ERROR_STOP on". The pg driver does not understand those.
function readSql(file) {
  return fs
    .readFileSync(path.join(dbDir, file), 'utf8')
    .split(/\r?\n/)
    .filter((line) => !line.startsWith('\\'))
    .join('\n');
}

async function ensureDatabase(connectionString) {
  const target = new URL(connectionString);
  const dbName = target.pathname.replace('/', '');
  const admin = new URL(connectionString);
  admin.pathname = '/postgres';

  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (rowCount === 0) {
      // identifiers cannot be parameterized, so only allow plain names here
      if (!/^[a-z0-9_]+$/i.test(dbName)) throw new Error(`Unsafe database name: ${dbName}`);
      await client.query(`CREATE DATABASE ${dbName}`);
      console.log(`Created database ${dbName}`);
    }
  } finally {
    await client.end();
  }
}

async function main() {
  await ensureDatabase(url);
  // same timezone rule as the app, so the seed's CURRENT_DATE is the clinic's "today"
  const client = new Client({ connectionString: url, options: `-c timezone=${process.env.APP_TIMEZONE || 'Asia/Kolkata'}` });
  await client.connect();
  try {
    await client.query(readSql('schema.sql'));
    console.log('schema.sql applied');
    await client.query(readSql('seed.sql'));
    console.log('seed.sql applied');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Database reset failed:', err.message);
  process.exit(1);
});
