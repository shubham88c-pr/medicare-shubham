'use strict';
const { z } = require('zod');
const { isValidDate } = require('../utils/dates');

// A query string value of '' means "not set". Without this, Number('') would silently become 0.
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const idParam = z.object({ id: z.coerce.number().int().positive('Invalid doctor id') });

const dateString = z.string().refine(isValidDate, 'Date must be a real date in YYYY-MM-DD format');

const listQuery = z
  .object({
    q: optional(z.string().trim().max(100)),
    specialization: optional(z.string().trim().max(80)),
    minExperience: optional(z.coerce.number().int().min(0).max(60)),
    minRating: optional(z.coerce.number().min(0).max(5)),
    minFee: optional(z.coerce.number().min(0)),
    maxFee: optional(z.coerce.number().min(0)),
    availability: optional(z.enum(['today', 'tomorrow'])),
    sort: optional(z.enum(['rating', 'fee_asc', 'fee_desc', 'experience'])),
    page: optional(z.coerce.number().int().min(1)),
    limit: optional(z.coerce.number().int().min(1).max(50)),
  })
  .refine((q) => q.minFee === undefined || q.maxFee === undefined || q.minFee <= q.maxFee, {
    message: 'Minimum fee cannot be higher than maximum fee',
    path: ['minFee'],
  });

const slotsQuery = z.object({ date: dateString });

const availabilityQuery = z.object({
  from: optional(dateString),
  days: optional(z.coerce.number().int().min(1).max(60)),
});

module.exports = { idParam, listQuery, slotsQuery, availabilityQuery };
