'use strict';
const { ZodError } = require('zod');
const AppError = require('../utils/AppError');
const env = require('../config/env');

const body = (status, message, errors) => {
  const out = { message, status, timestamp: new Date().toISOString() };
  if (errors) out.errors = errors;
  return out;
};

/** 404 for any /api route nothing matched. */
function notFound(req, res) {
  res.status(404).json(body(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Postgres error codes we translate into friendly client errors.
// https://www.postgresql.org/docs/current/errcodes-appendix.html
function fromPgError(err) {
  switch (err.code) {
    case '23505': // unique_violation
      return new AppError(409, 'This record already exists or the slot is already taken');
    case '23503': // foreign_key_violation
      return new AppError(409, 'This record is linked to other data and cannot be changed this way');
    case '23514': // check_violation
      return new AppError(400, 'A value is outside the allowed range');
    case '23502': // not_null_violation
      return new AppError(400, 'A required value is missing');
    case '22P02': // invalid_text_representation (e.g. bad enum/number)
      return new AppError(400, 'A value has an invalid format');
    default:
      return null;
  }
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let appErr = null;

  if (err instanceof AppError) {
    appErr = err;
  } else if (err instanceof ZodError) {
    const errors = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    appErr = new AppError(400, 'Validation failed', errors);
  } else if (err && err.type === 'entity.parse.failed') {
    appErr = new AppError(400, 'Request body is not valid JSON');
  } else if (err && err.type === 'entity.too.large') {
    appErr = new AppError(413, 'Request body is too large');
  } else if (err && typeof err.code === 'string') {
    appErr = fromPgError(err);
  }

  if (appErr) {
    return res.status(appErr.status).json(body(appErr.status, appErr.message, appErr.errors));
  }

  // Unknown = a bug. Log the details server-side, return nothing sensitive.
  if (!env.isTest) console.error('Unhandled error:', err);
  return res.status(500).json(body(500, 'Something went wrong on our side. Please try again.'));
}

module.exports = { notFound, errorHandler };
