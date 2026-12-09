'use strict';
const { z } = require('zod');
const { toMinutes } = require('../utils/dates');

const optional = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());
const blankToNull = (schema) => z.preprocess((v) => (v === '' || v === undefined ? null : v), schema.nullable());

const idParam = z.object({ id: z.coerce.number().int().positive('Invalid id') });

const name = z.string({ required_error: 'Name is required' }).trim().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long');
const email = z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Enter a valid email address').max(255);
const password = z.string({ required_error: 'Password is required' }).min(6, 'Password must be at least 6 characters').max(72, 'Password is too long');
const phone = blankToNull(z.string().trim().regex(/^[6-9]\d{9}$/, 'Phone must be a 10-digit Indian mobile number'));

// ---- doctor timings: { slotMinutes, weekly: { mon: [["10:00","13:00"], ...], ... } }
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const range = z.tuple([hhmm, hhmm]).refine(([a, b]) => toMinutes(a) < toMinutes(b), 'End time must be after start time');
const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const timings = z.object({
  slotMinutes: z.number().int().refine((n) => [10, 15, 20, 30, 45, 60].includes(n), 'Slot length must be 10, 15, 20, 30, 45 or 60 minutes'),
  weekly: z.object(Object.fromEntries(days.map((d) => [d, z.array(range).max(4).optional()]))).strict(),
}).superRefine((t, ctx) => {
  for (const d of days) {
    const rs = [...(t.weekly[d] || [])].sort((a, b) => toMinutes(a[0]) - toMinutes(b[0]));
    for (let i = 1; i < rs.length; i += 1) {
      if (toMinutes(rs[i][0]) < toMinutes(rs[i - 1][1])) ctx.addIssue({ code: 'custom', path: ['weekly', d], message: 'Time ranges overlap' });
    }
  }
});
const DEFAULT_TIMINGS = {
  slotMinutes: 30,
  weekly: Object.fromEntries(days.map((d) => [d, ['sat', 'sun'].includes(d) ? [] : [['10:00', '13:00'], ['14:00', '17:00']]])),
};

const doctorFields = {
  specialization: z.string({ required_error: 'Specialization is required' }).trim().min(2, 'Specialization is required').max(80),
  qualifications: blankToNull(z.string().trim().max(255)),
  experienceYears: z.coerce.number({ invalid_type_error: 'Experience must be a number' }).int('Experience must be whole years').min(0, 'Experience cannot be negative').max(60),
  consultationFee: z.coerce.number({ invalid_type_error: 'Fee must be a number' }).min(0, 'Fee cannot be negative').max(100000),
  bio: blankToNull(z.string().trim().max(2000)),
  timings: timings.optional(),
};

const patientFields = {
  age: blankToNull(z.coerce.number().int('Age must be a whole number').min(0).max(130)),
  gender: blankToNull(z.enum(['MALE', 'FEMALE', 'OTHER'])),
  bloodGroup: blankToNull(z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])),
  address: blankToNull(z.string().trim().max(500)),
  allergies: blankToNull(z.string().trim().max(500)),
  emergencyContact: blankToNull(z.string().trim().regex(/^[6-9]\d{9}$/, 'Emergency contact must be a 10-digit mobile number')),
};

const createDoctor = z.object({ name, email, password, phone, ...doctorFields }).transform((d) => ({ ...d, timings: d.timings || DEFAULT_TIMINGS }));
const updateDoctor = z.object({ name, phone, ...doctorFields });
const createPatient = z.object({ name, email, password, phone, ...patientFields });
const updatePatient = z.object({ name, phone, ...patientFields });
const createStaff = z.object({ name, email, password, phone, role: z.enum(['PHARMACIST', 'ADMIN'], { errorMap: () => ({ message: 'Role must be PHARMACIST or ADMIN' }) }) });
const statusBody = z.object({ active: z.boolean({ required_error: 'active is required', invalid_type_error: 'active must be true or false' }) });

const usersQuery = z.object({
  role: optional(z.enum(['PATIENT', 'DOCTOR', 'PHARMACIST', 'ADMIN'])),
  q: optional(z.string().trim().max(100)),
  status: optional(z.enum(['active', 'inactive'])),
  page: optional(z.coerce.number().int().min(1)),
  limit: optional(z.coerce.number().int().min(1).max(50)),
});
const searchQuery = z.object({ q: z.string().trim().min(2, 'Type at least 2 characters').max(100) });
const exportParam = z.object({ type: z.enum(['appointments', 'patients', 'doctors', 'orders', 'medicines']) });

module.exports = { idParam, createDoctor, updateDoctor, createPatient, updatePatient, createStaff, statusBody, usersQuery, searchQuery, exportParam };
