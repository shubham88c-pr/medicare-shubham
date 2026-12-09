'use strict';
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const repo = require('../repositories/adminRepository');
const doctorRepo = require('../repositories/doctorRepository');
const { toUser } = require('./adminService');
const slots = require('./slotService');
const { nowInClinic, trimSeconds } = require('../utils/dates');

/** The signed-in person's own account and role profile. */
async function get(user) {
  return toUser(await repo.findUser(user.id));
}

/**
 * Update the signed-in person's own profile. The id always comes from the token.
 * Role, email and active status can never be changed here.
 */
async function update(user, body) {
  const current = await repo.findUser(user.id);
  if (!current) throw AppError.notFound('Account not found');
  await withTransaction(async (client) => {
    await repo.updateUserBasics(client, user.id, body);
    if (user.role === 'PATIENT') await repo.updatePatient(client, user.id, body);
    if (user.role === 'DOCTOR') await repo.updateDoctor(client, user.id, body);
  });
  const result = { user: toUser(await repo.findUser(user.id)) };

  if (user.role === 'DOCTOR' && body.timings) {
    // New timings do not touch existing bookings. Tell the doctor which ones no longer fit.
    const doctor = result.user.doctor;
    const upcoming = await doctorRepo.bookedSlots([doctor.id], nowInClinic().date, '2100-01-01');
    result.appointmentsOutsideNewTimings = upcoming.filter((r) => !slots.workingSlots(body.timings, r.appointment_date).includes(trimSeconds(r.slot_time))).length;
  }
  return result;
}

module.exports = { get, update };
