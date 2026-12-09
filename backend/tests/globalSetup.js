'use strict';
// Runs once before the whole test run: rebuild the test database from schema.sql + seed.sql.
// The seed uses dates relative to "today", so a database seeded yesterday would make
// date-based tests (today's queue, upcoming appointments) fail for no real reason.
const { execFileSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'dbReset.js'), '--test'], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'test' },
  });
};
