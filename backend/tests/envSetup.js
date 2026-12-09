'use strict';
// Runs before every test file, before the app is loaded.
// The tests sign in many times from one address, so they must not hit the login rate limit that
// backend/.env sets for real use (20 per 15 minutes). dotenv never overrides a variable that is
// already set, so this wins. tests/rateLimit.test.js lowers it again to test the limiter itself.
process.env.AUTH_RATE_LIMIT_MAX = '1000';
