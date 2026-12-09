'use strict';
const { z } = require('zod');
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const idParam = z.object({ id: z.coerce.number().int().positive('Invalid order id') });

const line = z.object({
  medicineId: z.coerce.number({ invalid_type_error: 'Choose a medicine' }).int().positive('Choose a medicine'),
  quantity: z.coerce.number({ invalid_type_error: 'Quantity must be a number' })
    .int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(100, 'You can order at most 100 of one medicine'),
});

const createBody = z.object({
  prescriptionId: z.coerce.number().int().positive().optional(),
  items: z.array(line).min(1, 'Your cart is empty').max(30, 'An order can have at most 30 different medicines')
    .refine((arr) => new Set(arr.map((i) => i.medicineId)).size === arr.length, 'The same medicine appears twice in the cart'),
});

const listQuery = z.object({
  status: optional(z.enum(['PENDING', 'DELIVERED', 'CANCELLED'])),
  q: optional(z.string().trim().max(100)),
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(50)),
});

module.exports = { idParam, createBody, listQuery };
