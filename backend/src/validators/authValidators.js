'use strict';
const { z } = require('zod');

// Same rules the frontend shows inline. The server is the one that enforces them.
const email = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase() // the database also requires lowercase emails
  .email('Enter a valid email address')
  .max(255, 'Email is too long');

// bcrypt only uses the first 72 bytes, so a longer password gives a false sense of security.
const newPassword = z
  .string({ required_error: 'Password is required' })
  .min(6, 'Password must be at least 6 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/\d/, 'Password must include at least one number');

const phone = z
  .string({ required_error: 'Phone number is required' })
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9');

// Unknown keys (for example "role") are stripped, never trusted.
const registerSchema = z.object({
  name: z.string({ required_error: 'Name is required' }).trim().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long'),
  email,
  phone,
  password: newPassword,
});

// Login does not re-apply strength rules: it must accept whatever was valid when it was set.
const loginSchema = z.object({
  email,
  // The role card the user picked on the login screen. Optional so API clients can omit it.
  role: z.enum(['PATIENT', 'DOCTOR', 'PHARMACIST', 'ADMIN']).optional(),
  password: z.string({ required_error: 'Password is required' }).min(1, 'Password is required').max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'Current password is required' }).min(1, 'Current password is required').max(200),
  newPassword,
});

module.exports = { registerSchema, loginSchema, changePasswordSchema };
