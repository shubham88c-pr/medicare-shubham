'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/prescriptionController');
const validate = require('../middleware/validate');
const validateRequest = require('../middleware/validateRequest');
const { authenticate, requireRole } = require('../middleware/auth');
const v = require('../validators/prescriptionValidators');

router.use(authenticate);

// Writing and editing: the treating doctor only. Admins can read but not write.
router.post('/', requireRole('DOCTOR'), validate(v.createBody), ctrl.create);
router.put('/:id', requireRole('DOCTOR'), validateRequest({ params: v.idParam }), validate(v.updateBody), ctrl.update);

// Reading is scoped by role inside the service: patient = own, doctor = own, admin = all.
router.get('/', requireRole('PATIENT', 'DOCTOR', 'ADMIN'), validateRequest({ query: v.listQuery }), ctrl.list);
router.get('/:id', requireRole('PATIENT', 'DOCTOR', 'ADMIN'), validateRequest({ params: v.idParam }), ctrl.getOne);

module.exports = router;
