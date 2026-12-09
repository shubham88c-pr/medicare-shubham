'use strict';
const rateLimit = require('express-rate-limit');
const AppError = require('../utils/AppError');
const env = require('../config/env');

const tooMany = (req, res, next) =>
  next(new AppError(429, 'Too many attempts. Please wait a few minutes and try again.'));

const base = {
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: tooMany,
};

/**
 * Brute-force protection for login: N FAILED attempts per IP per 15 minutes.
 * Successful sign-ins are not counted, so someone switching between the four demo roles is never locked out,
 * while a password guesser (who mostly fails) is.
 */
const loginLimiter = rateLimit({ ...base, skipSuccessfulRequests: true });

/** Registration is limited by every attempt, to slow down mass account creation. */
const registerLimiter = rateLimit(base);

module.exports = { loginLimiter, registerLimiter };
