'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/orderController');
const validate = require('../middleware/validate');
const validateRequest = require('../middleware/validateRequest');
const { authenticate, requireRole } = require('../middleware/auth');
const v = require('../validators/orderValidators');

router.use(authenticate);

router.post('/', requireRole('PATIENT'), validate(v.createBody), ctrl.place);
router.get('/mine', requireRole('PATIENT'), validateRequest({ query: v.listQuery }), ctrl.list);
router.get('/:id', requireRole('PATIENT', 'PHARMACIST', 'ADMIN'), validateRequest({ params: v.idParam }), ctrl.getOne);
router.patch('/:id/cancel', requireRole('PATIENT', 'PHARMACIST', 'ADMIN'), validateRequest({ params: v.idParam }), ctrl.cancel);

module.exports = router;
