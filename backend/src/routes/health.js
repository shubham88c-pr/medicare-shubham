'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const db = require('../config/db');

// Public. Proves the API is up AND can reach PostgreSQL.
router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await db.query('SELECT now() AS server_time, current_database() AS database');
  res.json({
    status: 'ok',
    database: 'up',
    databaseName: rows[0].database,
    serverTime: rows[0].server_time,
  });
}));

module.exports = router;
