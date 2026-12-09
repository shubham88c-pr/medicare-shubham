'use strict';
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../utils/jwt');
const users = require('../repositories/userRepository');

/**
 * Requires a valid "Authorization: Bearer <token>" header.
 *
 * The token only proves WHO the caller is. We then load that user from the
 * database on every request and use the DATABASE's role and is_active, not
 * the claims inside the token. So:
 *   - deactivating an account blocks it immediately (no waiting for expiry)
 *   - changing a role takes effect immediately
 *   - a token with a forged "role: ADMIN" claim gains nothing
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw AppError.unauthorized('Authentication required');

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    throw AppError.unauthorized(
      err.name === 'TokenExpiredError' ? 'Your session has expired. Please sign in again.' : 'Invalid authentication token'
    );
  }

  const id = Number(payload.sub);
  if (!Number.isSafeInteger(id) || id <= 0) throw AppError.unauthorized('Invalid authentication token');

  const user = await users.findById(id);
  if (!user || !user.is_active) throw AppError.unauthorized('This account is not active');

  req.user = { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role };
  next();
});

/** Use AFTER authenticate. 401 = who are you?  403 = I know you, but you may not do this. */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(AppError.unauthorized('Authentication required'));
  if (!roles.includes(req.user.role)) return next(AppError.forbidden());
  return next();
};

module.exports = { authenticate, requireRole };
