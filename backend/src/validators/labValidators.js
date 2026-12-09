'use strict';
const { z } = require('zod');
const { isValidDate } = require('../utils/dates');
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const idParam = z.object({ id: z.coerce.number().int().positive('Invalid id') });
const testsQuery = z.object({
  q: optional(z.string().trim().max(100)),
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(50)),
});
const bookBody = z.object({
  labTestId: z.coerce.number({ invalid_type_error: 'Choose a test' }).int().positive('Choose a test'),
  bookingDate: z.string({ required_error: 'Choose a date' }).refine(isValidDate, 'Date must be a real date in YYYY-MM-DD format'),
  appointmentId: z.coerce.number().int().positive().optional(), // doctors: the visit this test belongs to
});
const listQuery = z.object({
  status: optional(z.enum(['BOOKED', 'SAMPLE_COLLECTED', 'REPORT_READY'])),
  q: optional(z.string().trim().max(100)),
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(50)),
});
const statusBody = z.object({
  status: z.enum(['SAMPLE_COLLECTED', 'REPORT_READY'], { errorMap: () => ({ message: 'Status must be SAMPLE_COLLECTED or REPORT_READY' }) }),
});

module.exports = { idParam, testsQuery, bookBody, listQuery, statusBody };
