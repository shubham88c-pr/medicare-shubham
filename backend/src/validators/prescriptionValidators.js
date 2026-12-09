'use strict';
const { z } = require('zod');
const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const idParam = z.object({ id: z.coerce.number().int().positive('Invalid prescription id') });

const text = (label) => z.string({ required_error: `${label} is required` }).trim().min(1, `${label} is required`).max(60, `${label} is too long (60 characters max)`);

const item = z.object({
  medicineId: z.coerce.number({ invalid_type_error: 'Choose a medicine' }).int().positive('Choose a medicine'),
  dose: text('Dose'),
  frequency: text('Frequency'),
  duration: text('Duration'),
  quantity: z.coerce.number({ invalid_type_error: 'Quantity must be a number' }).int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(1000, 'Quantity is too large'),
});

const items = z.array(item).min(1, 'Add at least one medicine').max(20, 'A prescription can have at most 20 medicines')
  .refine((arr) => new Set(arr.map((i) => i.medicineId)).size === arr.length, 'The same medicine is listed twice');

const notes = z.string().trim().max(1000, 'Advice is too long (1000 characters max)').optional().transform((v) => v || null);

const createBody = z.object({
  appointmentId: z.coerce.number({ invalid_type_error: 'Appointment is required' }).int().positive('Appointment is required'),
  notes,
  items,
});

const updateBody = z.object({ notes, items });

const listQuery = z.object({
  q: optional(z.string().trim().max(100)),
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(50)),
});

module.exports = { idParam, createBody, updateBody, listQuery };
