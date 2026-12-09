'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/doctorController');
const validateRequest = require('../middleware/validateRequest');
const { authenticate, requireRole } = require('../middleware/auth');
const { idParam, listQuery, slotsQuery, availabilityQuery } = require('../validators/doctorValidators');

// Per the role matrix only patients and admins search doctors and view slots.
router.use(authenticate, requireRole('PATIENT', 'ADMIN'));

router.get('/', validateRequest({ query: listQuery }), ctrl.list);
// must come before "/:id", otherwise "specializations" would be read as an id
router.get('/specializations', ctrl.specializations);
router.get('/:id', validateRequest({ params: idParam }), ctrl.profile);
router.get('/:id/slots', validateRequest({ params: idParam, query: slotsQuery }), ctrl.slots);
router.get('/:id/availability', validateRequest({ params: idParam, query: availabilityQuery }), ctrl.availability);

module.exports = router;
