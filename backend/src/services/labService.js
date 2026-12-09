'use strict';
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const repo = require('../repositories/labRepository');
const apptRepo = require('../repositories/appointmentRepository');
const profiles = require('../repositories/profileRepository');
const { buildPdf } = require('../utils/simplePdf');
const { nowInClinic, addDays } = require('../utils/dates');

const MAX_ADVANCE_DAYS = 60;
// the only moves a lab booking can make, one step at a time
const NEXT = { BOOKED: 'SAMPLE_COLLECTED', SAMPLE_COLLECTED: 'REPORT_READY' };

const toTest = (t) => ({ id: t.id, name: t.name, description: t.description, price: t.price, turnaroundHours: t.turnaround_hours });

function toBooking(b) {
  const days = Math.max(1, Math.ceil(b.turnaround_hours / 24));
  return {
    id: b.id,
    status: b.status,
    bookingDate: b.booking_date,
    expectedReportDate: addDays(b.booking_date, days),
    reportReady: b.status === 'REPORT_READY',
    test: { id: b.test_id, name: b.test_name, price: b.price, turnaroundHours: b.turnaround_hours },
    patient: { id: b.patient_id, name: b.patient_name },
    orderedBy: b.doctor_id ? { id: b.doctor_id, name: b.doctor_name } : null,
    createdAt: b.created_at,
  };
}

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
  return {};
}

async function listTests({ q, page = 1, limit = 20 }) {
  const { rows, total } = await repo.listTests({ q, limit, offset: (page - 1) * limit });
  return { data: rows.map(toTest), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

/** A patient books for themselves; a doctor orders a test for the patient of one of their own visits. */
async function book(user, { labTestId, bookingDate, appointmentId }) {
  const today = nowInClinic().date;
  if (bookingDate < today) throw AppError.badRequest('Invalid date: that day has already passed', [{ field: 'bookingDate', message: 'Choose today or a later date' }]);
  if (bookingDate > addDays(today, MAX_ADVANCE_DAYS)) throw AppError.badRequest(`Invalid date: bookings open only ${MAX_ADVANCE_DAYS} days ahead`, [{ field: 'bookingDate', message: 'Date is too far ahead' }]);
  const test = await repo.findTest(labTestId);
  if (!test) throw AppError.notFound('Lab test not found');

  let patientId; let doctorId = null;
  if (user.role === 'PATIENT') {
    patientId = (await scopeFor(user)).patientId;
  } else if (user.role === 'DOCTOR') {
    if (!appointmentId) throw AppError.badRequest('Choose the visit this test is for', [{ field: 'appointmentId', message: 'Visit is required' }]);
    doctorId = (await scopeFor(user)).doctorId;
    // the visit must be this doctor's own; the patient comes from it, never from the request
    const appt = await apptRepo.findScoped(appointmentId, { doctorId });
    if (!appt) throw AppError.notFound('Appointment not found');
    if (appt.status === 'CANCELLED' || appt.status === 'NO_SHOW') throw AppError.badRequest('Tests cannot be ordered for a cancelled or missed visit');
    patientId = appt.patient_id;
  } else {
    throw AppError.forbidden();
  }

  if (await repo.duplicateExists(patientId, labTestId, bookingDate)) {
    throw AppError.conflict(`${test.name} is already booked for that day`);
  }
  const id = await repo.insert({ patientId, testId: labTestId, doctorId, date: bookingDate });
  return toBooking(await repo.findScoped(id, {}));
}

async function list(user, { status, q, page = 1, limit = 10 }) {
  const scope = await scopeFor(user);
  const { rows, total } = await repo.list(scope, { status, q, limit, offset: (page - 1) * limit });
  return { data: rows.map(toBooking), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Admin moves a booking forward one step. Reaching REPORT_READY attaches the (simulated) report. */
async function advance(id, status) {
  await withTransaction(async (client) => {
    const row = await repo.lock(client, id);
    if (!row) throw AppError.notFound('Lab booking not found');
    if (NEXT[row.status] !== status) {
      const allowed = NEXT[row.status];
      throw AppError.badRequest(allowed
        ? `A ${row.status.replace('_', ' ').toLowerCase()} booking can only move to ${allowed.replace('_', ' ').toLowerCase()}`
        : 'The report is already ready');
    }
    await repo.setStatus(client, id, status, status === 'REPORT_READY' ? 'generated' : null);
  });
  return toBooking(await repo.findScoped(id, {}));
}

/** Simulated report: a real, valid PDF built on request, so nothing is stored on disk. */
async function report(user, id) {
  const row = await repo.findScoped(id, await scopeFor(user));
  if (!row) throw AppError.notFound('Lab booking not found');
  if (row.status !== 'REPORT_READY') throw AppError.conflict('The report is not ready yet');
  const b = toBooking(row);
  const pdf = buildPdf([
    { text: 'MediCare - Laboratory Report', size: 20, bold: true },
    { text: 'Simulated report generated for demonstration', size: 10, gap: 4 },
    { text: `Report no: LAB-${b.id}`, size: 12, gap: 24 },
    { text: `Patient: ${b.patient.name}`, size: 12 },
    { text: `Test: ${b.test.name}`, size: 12 },
    { text: `Sample date: ${b.bookingDate}`, size: 12 },
    { text: `Ordered by: ${b.orderedBy ? b.orderedBy.name : 'Self-booked by patient'}`, size: 12 },
    { text: 'Result summary', size: 14, bold: true, gap: 24 },
    { text: 'Values are within the reference range (demonstration data).', size: 12 },
    { text: 'This document is not a medical record. Please consult your doctor.', size: 10, gap: 24 },
  ]);
  return { pdf, filename: `lab-report-${b.id}.pdf` };
}

module.exports = { listTests, book, list, advance, report };
