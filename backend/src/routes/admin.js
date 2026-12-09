'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/adminController');
const validate = require('../middleware/validate');
const validateRequest = require('../middleware/validateRequest');
const { authenticate, requireRole } = require('../middleware/auth');
const v = require('../validators/adminValidators');

// Everything under /admin is admin-only. One check here covers every route below it.
router.use(authenticate, requireRole('ADMIN'));

router.get('/dashboard', ctrl.dashboard);
router.get('/search', validateRequest({ query: v.searchQuery }), ctrl.search);
router.get('/export/:type', validateRequest({ params: v.exportParam }), ctrl.exportCsv);

router.get('/users', validateRequest({ query: v.usersQuery }), ctrl.listUsers);
router.post('/doctors', validate(v.createDoctor), ctrl.createDoctor);
router.put('/doctors/:id', validateRequest({ params: v.idParam }), validate(v.updateDoctor), ctrl.updateDoctor);
router.post('/patients', validate(v.createPatient), ctrl.createPatient);
router.put('/patients/:id', validateRequest({ params: v.idParam }), validate(v.updatePatient), ctrl.updatePatient);
router.post('/staff', validate(v.createStaff), ctrl.createStaff);
router.patch('/users/:id/status', validateRequest({ params: v.idParam }), validate(v.statusBody), ctrl.setActive);

module.exports = router;
