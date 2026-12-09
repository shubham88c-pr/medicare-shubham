'use strict';
const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  TEST_DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  // Max login/register attempts per IP per 15 minutes. Higher in tests so they do not trip it.
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  // Fail fast with a readable message instead of crashing later with a vague error.
  console.error(`Invalid environment configuration. Check backend/.env\n${problems}`);
  process.exit(1);
}

const env = parsed.data;

// Tests must never touch the development database.
if (env.NODE_ENV === 'test') {
  if (!env.TEST_DATABASE_URL) {
    console.error('NODE_ENV=test requires TEST_DATABASE_URL in backend/.env');
    process.exit(1);
  }
  env.DATABASE_URL = env.TEST_DATABASE_URL;
}

env.AUTH_RATE_LIMIT_MAX = env.AUTH_RATE_LIMIT_MAX ?? (env.NODE_ENV === 'test' ? 1000 : 20);

module.exports = {
  ...env,
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  corsOrigins: env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
};
