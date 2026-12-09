'use strict';
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const orders = require('../controllers/orderController');
const pharmacy = require('../services/pharmacyService');
const validateRequest = require('../middleware/validateRequest');
const { authenticate, requireRole } = require('../middleware/auth');
const v = require('../validators/orderValidators');

router.use(authenticate, requireRole('PHARMACIST', 'ADMIN'));

router.get('/dashboard', asyncHandler(async (req, res) => res.json(await pharmacy.dashboard())));
router.get('/orders', validateRequest({ query: v.listQuery }), orders.list);
router.patch('/orders/:id/fulfil', validateRequest({ params: v.idParam }), orders.fulfil);

module.exports = router;
