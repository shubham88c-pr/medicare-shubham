'use strict';
// Loaded by every test file. Runs ONCE after each file: remove rows the tests created
// (emails starting with "jest."), then close the pool so Jest can exit cleanly.
const db = require('../src/config/db');
const { cleanupTestUsers } = require('./helpers');

afterAll(async () => {
  await cleanupTestUsers();
  await db.close();
});
