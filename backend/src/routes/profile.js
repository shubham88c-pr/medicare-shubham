'use strict';
const router = require('express').Router();
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/profileService');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const v = require('../validators/adminValidators');

router.use(authenticate);

// Each role may edit different things about itself. Pharmacists and admins only have a name and phone.
const BASIC = z.object({
  name: z.string({ required_error: 'Name is required' }).trim().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.preprocess((x) => (x === '' || x === undefined ? null : x), z.string().trim().regex(/^[6-9]\d{9}$/, 'Phone must be a 10-digit Indian mobile number').nullable()),
});
const SCHEMAS = { PATIENT: v.updatePatient, DOCTOR: v.updateDoctor, PHARMACIST: BASIC, ADMIN: BASIC };

router.get('/', asyncHandler(async (req, res) => res.json({ user: await service.get(req.user) })));
router.put('/', (req, res, next) => validate(SCHEMAS[req.user.role])(req, res, next),
  asyncHandler(async (req, res) => res.json(await service.update(req.user, req.body))));

module.exports = router;
