'use strict';
const bcrypt = require('bcrypt');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const users = require('../repositories/userRepository');
const { signToken } = require('../utils/jwt');

const BCRYPT_COST = 10;

// Compared against when the email does not exist, so "unknown email" takes about
// as long as "wrong password" and timing cannot reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-just-for-timing', BCRYPT_COST);

/** The only shape of a user the API ever returns. password_hash can never leak through this. */
const toPublic = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

async function register({ name, email, phone, password }) {
  if (await users.findByEmail(email)) {
    throw AppError.conflict('An account with this email already exists');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  let user;
  try {
    user = await withTransaction((client) => users.createPatient(client, { name, email, phone, passwordHash }));
  } catch (err) {
    // Two people registering the same email at the same instant: the DB unique index decides.
    if (err.code === '23505') throw AppError.conflict('An account with this email already exists');
    throw err;
  }
  return { user: toPublic(user), token: signToken(user) };
}

async function login({ email, password, role }) {
  const user = await users.findByEmail(email);
  const matches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  // Same message for "no such email" and "wrong password": never say which one was wrong.
  if (!user || !matches) throw AppError.unauthorized('Invalid email or password');

  // Checked only AFTER the password is right, so it cannot be used to probe for accounts.
  if (!user.is_active) throw AppError.forbidden('This account has been deactivated. Please contact the hospital administrator.');

  // The role card is a convenience check, not a security control (the DB role is what counts).
  // Only said AFTER the password is right, so it cannot be used to find out who has an account.
  if (role && role !== user.role) {
    throw AppError.forbidden(`This account is not a ${role.toLowerCase()} account. Pick the role you registered with.`);
  }

  return { user: toPublic(user), token: signToken(user) };
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await users.findWithHashById(userId);
  if (!user) throw AppError.unauthorized();

  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    // 400, not 401: a typo here must not log the person out.
    throw AppError.badRequest('Current password is incorrect', [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }
  if (currentPassword === newPassword) {
    throw AppError.badRequest('New password must be different from the current one', [
      { field: 'newPassword', message: 'Choose a password you have not used just now' },
    ]);
  }
  await users.updatePasswordHash(userId, await bcrypt.hash(newPassword, BCRYPT_COST));
}

module.exports = { register, login, changePassword, toPublic };
