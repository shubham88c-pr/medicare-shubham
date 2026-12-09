'use strict';
// Writes database/medicare_dump.sql from the database in DATABASE_URL (needs the pg_dump program,
// which comes with PostgreSQL). Plain SQL, no owners or grants, so it restores on any machine:
//
//   createdb -U postgres medicare
//   psql -U postgres -d medicare -f database/medicare_dump.sql
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing in backend/.env');
  process.exit(1);
}

const out = path.join(__dirname, '..', '..', 'database', 'medicare_dump.sql');
try {
  execFileSync('pg_dump', ['--no-owner', '--no-privileges', '--encoding=UTF8', '--file', out, process.env.DATABASE_URL], { stdio: 'inherit' });
  // Recent pg_dump versions add "\restrict" / "\unrestrict" lines that older psql versions
  // (a reviewer may have PostgreSQL 15) do not understand. They are only a safety feature for
  // dumps from untrusted sources, so we drop them from our own file.
  const cleaned = fs.readFileSync(out, 'utf8').split('\n').filter((line) => !/^\\(un)?restrict\b/.test(line)).join('\n');
  fs.writeFileSync(out, cleaned);
  console.log(`Dump written to ${out}`);
} catch (err) {
  console.error('pg_dump failed. Is PostgreSQL installed and on your PATH?', err.message);
  process.exit(1);
}
