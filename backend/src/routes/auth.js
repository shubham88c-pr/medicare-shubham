'use strict';
const router = require('express').Router();
const ctrl = require('../controllers/authController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimit');
const { registerSchema, loginSchema, changePasswordSchema } = require('../validators/authValidators');

router.post('/register', registerLimiter, validate(registerSchema), ctrl.register);
router.post('/login', loginLimiter, validate(loginSchema), ctrl.login);
router.get('/me', authenticate, ctrl.me);
router.patch('/password', authenticate, validate(changePasswordSchema), ctrl.changePassword);
// There is no /logout endpoint on purpose: a JWT is stateless, so logging out means the
// client deletes its token. (Revocation lists are out of scope; expiry is 1 hour.)

module.exports = router;
