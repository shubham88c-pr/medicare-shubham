'use strict';
const { z } = require('zod');
const { isValidDate } = require('../utils/dates');
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const idParam = z.object({ id: z.coerce.number().int().positive('Invalid medicine id') });

const ids = z.preprocess((v) => (typeof v === 'string' && v !== '' ? v.split(',') : undefined),
  z.array(z.coerce.number().int().positive()).min(1).max(50).optional());

const listQuery = z.object({
  ids,
  q: optional(z.string().trim().max(100)),
  category: optional(z.string().trim().max(60)),
  stock: optional(z.enum(['in', 'low', 'out', 'expired'])),
  includeInactive: optional(z.enum(['true', 'false'])),
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(50)),
});

const body = z.object({
  name: z.string({ required_error: 'Name is required' }).trim().min(2, 'Name must be at least 2 characters').max(120, 'Name is too long'),
  category: z.string({ required_error: 'Category is required' }).trim().min(2, 'Category is required').max(60, 'Category is too long'),
  description: z.string().trim().max(1000, 'Description is too long').optional().transform((v) => v || null),
  price: z.coerce.number({ invalid_type_error: 'Price must be a number' }).min(0, 'Price cannot be negative').max(1000000, 'Price is too high'),
  stock: z.coerce.number({ invalid_type_error: 'Stock must be a number' }).int('Stock must be a whole number').min(0, 'Stock cannot be negative').max(1000000, 'Stock is too high'),
  expiryDate: z.string({ required_error: 'Expiry date is required' }).refine(isValidDate, 'Expiry must be a real date (YYYY-MM-DD)'),
});

const updateBody = body.extend({ isActive: z.boolean().default(true) });

const restockBody = z.object({
  quantity: z.coerce.number({ invalid_type_error: 'Quantity must be a number' }).int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(100000, 'Quantity is too large'),
});

module.exports = { idParam, body, updateBody, restockBody, listQuery };
