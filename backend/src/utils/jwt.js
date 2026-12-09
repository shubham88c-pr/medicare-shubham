'use strict';
const jwt = require('jsonwebtoken');
const env = require('../config/env');

// Pin the algorithm on BOTH sign and verify. Without pinning, a forged token that
// claims "alg: none" could be accepted by a misconfigured verifier.
const ALGORITHM = 'HS256';

/** The token carries id (as `sub`), email and role, as the task requires. */
function signToken(user) {
  return jwt.sign({ email: user.email, role: user.role }, env.JWT_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: env.JWT_EXPIRES_IN,
    subject: String(user.id),
  });
}

function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITHM] });
}

module.exports = { signToken, verifyToken };
