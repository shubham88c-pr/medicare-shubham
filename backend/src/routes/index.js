'use strict';
const router = require('express').Router();
const lab = require('./lab');

// Every feature router and where it is mounted. Kept as a table so the API documentation
// test can list the real routes and compare them with docs/API.md.
const mounts = [
  ['/health', require('./health')],
  ['/meta', require('./meta')],
  ['/auth', require('./auth')],
  ['/profile', require('./profile')],
  ['/doctors', require('./doctors')],
  ['/appointments', require('./appointments')],
  ['/patients', require('./patients')],
  ['/medicines', require('./medicines')],
  ['/prescriptions', require('./prescriptions')],
  ['/orders', require('./orders')],
  ['/pharmacy', require('./pharmacy')],
  ['/lab-tests', lab.tests],
  ['/lab-bookings', lab.bookings],
  ['/reviews', require('./reviews')],
  ['/admin', require('./admin')],
];

for (const [path, sub] of mounts) router.use(path, sub);

/** "GET /api/v1/doctors/:id" style list of every route that is actually registered. */
router.listRoutes = (base = '/api/v1') => {
  const out = [];
  for (const [prefix, sub] of mounts) {
    for (const layer of sub.stack) {
      if (!layer.route) continue;
      const path = layer.route.path === '/' ? '' : layer.route.path;
      for (const method of Object.keys(layer.route.methods)) out.push(`${method.toUpperCase()} ${base}${prefix}${path}`);
    }
  }
  return out.sort();
};

module.exports = router;
