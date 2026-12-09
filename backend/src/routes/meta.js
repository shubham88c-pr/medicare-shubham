'use strict';
const router = require('express').Router();
const env = require('../config/env');
const { nowInClinic } = require('../utils/dates');

// Public and harmless: tells the browser which timezone the clinic runs in, so "today" on every
// date picker agrees with the server's "today" even when the visitor's device is set differently.
router.get('/', (req, res) => {
  const now = nowInClinic();
  res.json({ timezone: env.APP_TIMEZONE, today: now.date, time: now.time });
});

module.exports = router;
