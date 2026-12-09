'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/medicineController');
const validateRequest = require('../middleware/validateRequest');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const v = require('../validators/medicineValidators');

// Every signed-in role may browse the catalogue: patients to shop, doctors to prescribe, staff to manage.
router.use(authenticate);
router.get('/', validateRequest({ query: v.listQuery }), ctrl.list);
router.get('/categories', ctrl.categories);


// Managing the medicine master list: pharmacy staff and admins only.
const staff = requireRole('PHARMACIST', 'ADMIN');
router.post('/', staff, validate(v.body), ctrl.create);
router.put('/:id', staff, validateRequest({ params: v.idParam }), validate(v.updateBody), ctrl.update);
router.delete('/:id', staff, validateRequest({ params: v.idParam }), ctrl.remove);
router.post('/:id/restock', staff, validateRequest({ params: v.idParam }), validate(v.restockBody), ctrl.restock);

module.exports = router;
