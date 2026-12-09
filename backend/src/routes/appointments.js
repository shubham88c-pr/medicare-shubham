'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/appointmentController');
const validate = require('../middleware/validate');
const validateRequest = require('../middleware/validateRequest');
const { authenticate, requireRole } = require('../middleware/auth');
const v = require('../validators/appointmentValidators');

router.use(authenticate);

router.post('/', requireRole('PATIENT', 'ADMIN'), validate(v.createBody), ctrl.create);
// "/mine" must be declared before "/:id"
router.get('/mine', requireRole('PATIENT'), validateRequest({ query: v.listQuery }), ctrl.listMine);
// Doctors see only their own appointments, admins see all (the service picks the scope from the token).
router.get('/', requireRole('DOCTOR', 'ADMIN'), validateRequest({ query: v.listQuery }), ctrl.listMine);
router.get('/stats', requireRole('DOCTOR'), ctrl.doctorStats);
router.get('/queue', requireRole('DOCTOR'), validateRequest({ query: v.queueQuery }), ctrl.queue);
router.patch('/:id/status', requireRole('DOCTOR', 'ADMIN'),
  validateRequest({ params: v.idParam }), validate(v.outcomeBody), ctrl.setOutcome);
router.get('/:id', requireRole('PATIENT', 'DOCTOR', 'ADMIN'), validateRequest({ params: v.idParam }), ctrl.getOne);
router.patch('/:id/cancel', requireRole('PATIENT', 'ADMIN'), validateRequest({ params: v.idParam }), ctrl.cancel);
router.patch('/:id/reschedule', requireRole('PATIENT', 'ADMIN'),
  validateRequest({ params: v.idParam }), validate(v.rescheduleBody), ctrl.reschedule);

module.exports = router;
