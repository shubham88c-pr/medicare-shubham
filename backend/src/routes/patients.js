'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/appointmentController');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate, requireRole('PATIENT'));
// "me" = the person in the token. There is deliberately no /patients/:id route.
router.get('/me/dashboard', ctrl.patientDashboard);

module.exports = router;
