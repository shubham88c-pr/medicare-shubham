'use strict';

/**
 * An error whose message is safe to show to the client.
 * Anything that is NOT an AppError is treated as a bug and returned as a
 * generic 500 so internals never leak.
 */
class AppError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.errors = errors; // optional: field-level details
  }
  static badRequest(msg = 'Bad request', errors) { return new AppError(400, msg, errors); }
  static unauthorized(msg = 'Authentication required') { return new AppError(401, msg); }
  static forbidden(msg = 'You do not have permission to do this') { return new AppError(403, msg); }
  static notFound(msg = 'Resource not found') { return new AppError(404, msg); }
  static conflict(msg = 'Conflict') { return new AppError(409, msg); }
}

module.exports = AppError;
