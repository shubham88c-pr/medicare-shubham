'use strict';
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const apptRepo = require('../repositories/appointmentRepository');
const doctorRepo = require('../repositories/doctorRepository');
const profiles = require('../repositories/profileRepository');
const slots = require('./slotService');
const { nowInClinic, addDays, trimSeconds } = require('../utils/dates');

// pg reports which unique index was hit, so we can say exactly what went wrong.
const DOCTOR_SLOT_INDEX = 'ux_appointments_doctor_slot';
const PATIENT_SLOT_INDEX = 'ux_appointments_patient_slot';

const isFuture = (a, now) =>
  a.appointment_date > now.date || (a.appointment_date === now.date && trimSeconds(a.slot_time) > now.time);

function toAppointment(a, now) {
  const open = a.status === 'CONFIRMED' && isFuture(a, now);
  return {
    id: a.id,
    date: a.appointment_date,
    time: trimSeconds(a.slot_time),
    reason: a.reason,
    status: a.status,
    fee: a.fee,
    doctor: { id: a.doctor_id, name: a.doctor_name, specialization: a.specialization },
    patient: { id: a.patient_id, name: a.patient_name, age: a.age, gender: a.gender, bloodGroup: a.blood_group, allergies: a.allergies },
    prescriptionId: a.prescription_id,
    review: a.review_rating ?? null,
    canReview: a.status === 'COMPLETED' && a.review_rating == null,
    canCancel: open,
    canReschedule: open && a.doctor_active,
    createdAt: a.created_at,
  };
}

/**
 * Who is asking, and which rows may they touch?
 * The ids come from the database via the JWT's user id; nothing here trusts the request body.
 */
async function scopeFor(user) {
  if (user.role === 'PATIENT') {
    const patientId = await profiles.patientIdForUser(user.id);
    if (!patientId) throw AppError.forbidden('No patient profile found for this account');
    return { patientId };
  }
  if (user.role === 'DOCTOR') {
    const doctorId = await profiles.doctorIdForUser(user.id);
    if (!doctorId) throw AppError.forbidden('No doctor profile found for this account');
    return { doctorId };
  }
  return {}; // ADMIN
}

/** Throws the right 400 for a date/time that cannot be booked. Returns nothing when it is fine. */
async function assertSlotBookable(doctor, date, time, now, ignoreAppointmentId) {
  if (date > addDays(now.date, slots.MAX_ADVANCE_DAYS)) {
    throw AppError.badRequest(`Invalid date: appointments open only ${slots.MAX_ADVANCE_DAYS} days ahead`);
  }
  const rows = await doctorRepo.bookedSlots([doctor.id], date, date);
  const booked = new Set(
    rows.filter((r) => r.id !== ignoreAppointmentId).map((r) => trimSeconds(r.slot_time)));
  const verdict = slots.slotBookability(doctor.timings, date, time, booked, now);
  if (verdict === 'PAST') throw AppError.badRequest('Invalid slot: that time has already passed');
  if (verdict === 'NOT_A_SLOT') {
    throw AppError.badRequest('Invalid slot: the doctor does not see patients at that date and time');
  }
  if (verdict === 'BOOKED') throw AppError.conflict('Slot already booked, please pick another');
}

/** Turn the database's unique-index errors into clear 409s. Anything else is rethrown. */
function translateConflict(err) {
  if (err.code === '23505') {
    if (err.constraint === DOCTOR_SLOT_INDEX) return AppError.conflict('Slot already booked, please pick another');
    if (err.constraint === PATIENT_SLOT_INDEX) {
      return AppError.conflict('You already have another appointment at this date and time');
    }
  }
  return err;
}

async function create(user, { doctorId, date, time, reason, patientId: requestedPatientId }) {
  let patientId;
  if (user.role === 'PATIENT') {
    // a patient always books for themselves: any patientId in the body is ignored
    patientId = (await scopeFor(user)).patientId;
  } else if (user.role === 'ADMIN') {
    // the front desk books on behalf of a patient, so the admin must say which one
    if (!requestedPatientId) throw AppError.badRequest('Choose the patient to book for', [{ field: 'patientId', message: 'Patient is required' }]);
    const exists = await apptRepo.activePatientExists(requestedPatientId);
    if (!exists) throw AppError.notFound('Patient not found or deactivated');
    patientId = requestedPatientId;
  } else {
    throw AppError.forbidden();
  }
  const now = nowInClinic();

  const doctor = await doctorRepo.findActiveById(doctorId);
  if (!doctor) throw AppError.notFound('This doctor is not available for booking');

  await assertSlotBookable(doctor, date, time, now);

  let id;
  try {
    id = await withTransaction((client) =>
      apptRepo.insert(client, { patientId, doctorId, date, time, reason, fee: doctor.consultation_fee }));
  } catch (err) {
    // Two patients clicking the same slot at once both pass the check above.
    // The partial unique index lets only one INSERT through; the other lands here.
    throw translateConflict(err);
  }
  return toAppointment(await apptRepo.findScoped(id, {}), now);
}

async function listMine(user, { view, status, q, date, doctorId, page = 1, limit = 10 }) {
  const scope = await scopeFor(user);
  // only admins may look at one particular doctor's appointments; everyone else is already scoped
  if (user.role === 'ADMIN' && doctorId) scope.doctorId = doctorId;
  const now = nowInClinic();
  const { rows, total } = await apptRepo.list(scope, {
    view: view || 'all', status, q, date, limit, offset: (page - 1) * limit, now,
  });
  return {
    data: rows.map((a) => toAppointment(a, now)),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

async function getOne(user, id) {
  const scope = await scopeFor(user);
  const row = await apptRepo.findScoped(id, scope);
  // Someone else's appointment looks exactly like one that does not exist.
  if (!row) throw AppError.notFound('Appointment not found');
  return toAppointment(row, nowInClinic());
}

function assertChangeable(row, now, verb) {
  if (row.status === 'COMPLETED') throw AppError.badRequest(`A completed appointment cannot be ${verb}`);
  if (row.status === 'CANCELLED') throw AppError.badRequest('This appointment is already cancelled');
  if (row.status === 'NO_SHOW') throw AppError.badRequest(`A missed appointment cannot be ${verb}`);
  if (!isFuture(row, now)) throw AppError.badRequest(`This appointment time has already passed and cannot be ${verb}`);
}

async function cancel(user, id) {
  if (user.role !== 'PATIENT' && user.role !== 'ADMIN') throw AppError.forbidden();
  const scope = await scopeFor(user);
  const now = nowInClinic();
  await withTransaction(async (client) => {
    const row = await apptRepo.lockScoped(client, id, scope);
    if (!row) throw AppError.notFound('Appointment not found');
    assertChangeable(row, now, 'cancelled');
    await apptRepo.setStatus(client, id, 'CANCELLED');
  });
  return toAppointment(await apptRepo.findScoped(id, scope), now);
}

async function reschedule(user, id, { date, time }) {
  if (user.role !== 'PATIENT' && user.role !== 'ADMIN') throw AppError.forbidden();
  const scope = await scopeFor(user);
  const now = nowInClinic();
  try {
    await withTransaction(async (client) => {
      const row = await apptRepo.lockScoped(client, id, scope);
      if (!row) throw AppError.notFound('Appointment not found');
      assertChangeable(row, now, 'rescheduled');

      const doctor = await doctorRepo.findActiveById(row.doctor_id);
      if (!doctor) throw AppError.badRequest('This doctor is no longer available. Please cancel and book another doctor.');
      if (date === row.appointment_date && time === trimSeconds(row.slot_time)) {
        throw AppError.badRequest('Choose a different date or time from the current appointment');
      }
      await assertSlotBookable(doctor, date, time, now, row.id);
      await apptRepo.move(client, id, date, time);
    });
  } catch (err) {
    throw translateConflict(err);
  }
  return toAppointment(await apptRepo.findScoped(id, scope), now);
}

/** One day's queue for the signed-in doctor, in slot order, with a small summary for the header. */
async function queue(user, date) {
  const scope = await scopeFor(user);
  const now = nowInClinic();
  const day = date || now.date;
  const { rows } = await apptRepo.list(scope, { view: 'all', date: day, limit: 100, offset: 0, now });
  const data = rows.map((a) => toAppointment(a, now));
  const count = (s) => data.filter((a) => a.status === s).length;
  return {
    date: day,
    summary: {
      total: data.length, confirmed: count('CONFIRMED'), completed: count('COMPLETED'),
      noShow: count('NO_SHOW'), cancelled: count('CANCELLED'),
    },
    data,
  };
}

/** Doctor (own patients) or admin marks a visit Completed / No-show. Only CONFIRMED visits can change. */
async function setOutcome(user, id, status) {
  const scope = await scopeFor(user);
  const now = nowInClinic();
  await withTransaction(async (client) => {
    const row = await apptRepo.lockScoped(client, id, scope);
    if (!row) throw AppError.notFound('Appointment not found');
    if (row.status !== 'CONFIRMED') {
      throw AppError.badRequest(`This appointment is already ${row.status.toLowerCase().replace('_', '-')} and cannot be changed`);
    }
    // a visit that has not happened yet (a later day) cannot be marked as done or missed
    if (row.appointment_date > now.date) throw AppError.badRequest('This appointment is in the future and cannot be closed yet');
    await apptRepo.setStatus(client, id, status);
  });
  return toAppointment(await apptRepo.findScoped(id, scope), now);
}

async function doctorStats(user) {
  const { doctorId } = await scopeFor(user);
  const s = await apptRepo.doctorStats(doctorId, nowInClinic().date);
  return {
    todayTotal: s.today_total, todayPending: s.today_pending, todayCompleted: s.today_completed,
    nextSevenDays: s.next_week, patientsSeen: s.patients_seen, rating: s.rating, reviewCount: s.review_count,
  };
}

module.exports = { doctorStats, queue, setOutcome, create, listMine, getOne, cancel, reschedule, toAppointment, scopeFor };
