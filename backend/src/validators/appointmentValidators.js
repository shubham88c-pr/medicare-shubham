'use strict';
const { z } = require('zod');
const { isValidDate } = require('../utils/dates');

const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const date = z.string({ required_error: 'Date is required' }).refine(isValidDate, 'Date must be a real date in YYYY-MM-DD format');
const time = z
  .string({ required_error: 'Time is required' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM format (24 hour)');

const idParam = z.object({ id: z.coerce.number().int().positive('Invalid appointment id') });

const createBody = z.object({
  doctorId: z.coerce.number({ invalid_type_error: 'Choose a doctor' }).int().positive('Choose a doctor'),
  date,
  time,
  patientId: z.coerce.number().int().positive().optional(), // used only when an admin books for a patient
  reason: z.string({ required_error: 'Reason is required' }).trim().min(3, 'Tell the doctor the reason in a few words').max(500, 'Reason is too long (500 characters max)'),
});

const rescheduleBody = z.object({ date, time });

const listQuery = z.object({
  view: optional(z.enum(['upcoming', 'past', 'all'])),
  status: optional(z.enum(['CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])),
  q: optional(z.string().trim().max(100)),
  date: optional(date),
  doctorId: optional(z.coerce.number().int().positive()),
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(50)),
});

const outcomeBody = z.object({ status: z.enum(['COMPLETED', 'NO_SHOW'], { errorMap: () => ({ message: 'Status must be COMPLETED or NO_SHOW' }) }) });

const queueQuery = z.object({ date: optional(date) });

module.exports = { outcomeBody, queueQuery, idParam, createBody, rescheduleBody, listQuery };
