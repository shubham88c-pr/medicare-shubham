'use strict';
const router = require('express').Router();
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const profiles = require('../repositories/profileRepository');

const body = z.object({
  appointmentId: z.coerce.number({ invalid_type_error: 'Choose a visit' }).int().positive('Choose a visit'),
  rating: z.coerce.number({ invalid_type_error: 'Rating must be a number' }).int('Rating must be a whole number').min(1, 'Rating must be 1 to 5').max(5, 'Rating must be 1 to 5'),
  comment: z.string().trim().max(1000, 'Comment is too long').optional().transform((v) => v || null),
});

router.use(authenticate, requireRole('PATIENT'));

// Only the patient of a COMPLETED visit may review it, once.
router.post('/', validate(body), asyncHandler(async (req, res) => {
  const patientId = await profiles.patientIdForUser(req.user.id);
  const { appointmentId, rating, comment } = req.body;

  const review = await withTransaction(async (client) => {
    const { rows } = await client.query(
      'SELECT id, doctor_id, status FROM appointments WHERE id = $1 AND patient_id = $2 FOR UPDATE', [appointmentId, patientId]);
    if (!rows[0]) throw AppError.notFound('Appointment not found');
    if (rows[0].status !== 'COMPLETED') throw AppError.badRequest('You can review a visit only after it is completed');
    const doctorId = rows[0].doctor_id;
    try {
      await client.query(
        'INSERT INTO reviews (appointment_id, doctor_id, patient_id, rating, comment) VALUES ($1, $2, $3, $4, $5)',
        [appointmentId, doctorId, patientId, rating, comment]);
    } catch (err) {
      if (err.code === '23505') throw AppError.conflict('You have already reviewed this visit');
      throw err;
    }
    // the doctor's rating is always the average of the real reviews
    await client.query(
      'UPDATE doctors SET rating = COALESCE((SELECT ROUND(AVG(rating), 1) FROM reviews WHERE doctor_id = $1), 0) WHERE id = $1', [doctorId]);
    const r = await client.query('SELECT rating FROM doctors WHERE id = $1', [doctorId]);
    return { appointmentId, rating, comment, doctorRating: Number(r.rows[0].rating) };
  });
  res.status(201).json({ review });
}));

module.exports = router;
