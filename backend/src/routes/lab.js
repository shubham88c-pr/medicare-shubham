'use strict';
const express = require('express');
const ctrl = require('../controllers/labController');
const validate = require('../middleware/validate');
const validateRequest = require('../middleware/validateRequest');
const { authenticate, requireRole } = require('../middleware/auth');
const v = require('../validators/labValidators');

const tests = express.Router();
tests.use(authenticate);
tests.get('/', validateRequest({ query: v.testsQuery }), ctrl.tests);

const bookings = express.Router();
bookings.use(authenticate);
// patients book for themselves, doctors order for a patient of their own visit
bookings.post('/', requireRole('PATIENT', 'DOCTOR'), validate(v.bookBody), ctrl.book);
// the service scopes the list: patient = own, doctor = tests they ordered, admin = all
bookings.get('/', requireRole('PATIENT', 'DOCTOR', 'ADMIN'), validateRequest({ query: v.listQuery }), ctrl.list);
bookings.get('/:id/report', requireRole('PATIENT', 'DOCTOR', 'ADMIN'), validateRequest({ params: v.idParam }), ctrl.report);
bookings.patch('/:id/status', requireRole('ADMIN'), validateRequest({ params: v.idParam }), validate(v.statusBody), ctrl.advance);

module.exports = { tests, bookings };
