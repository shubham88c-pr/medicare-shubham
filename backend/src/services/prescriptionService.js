'use strict';
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const rxRepo = require('../repositories/prescriptionRepository');
const apptRepo = require('../repositories/appointmentRepository');
const medRepo = require('../repositories/medicineRepository');
const profiles = require('../repositories/profileRepository');
const { toMedicine } = require('./medicineView');
const { nowInClinic, trimSeconds } = require('../utils/dates');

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
  return {}; // ADMIN: read-only access to everything (enforced by the routes)
}

const summary = (r) => ({
  id: r.id,
  appointmentId: r.appointment_id,
  createdAt: r.created_at,
  visitDate: r.appointment_date,
  reason: r.reason,
  notes: r.notes,
  itemCount: r.item_count,
  doctor: { id: r.doctor_id, name: r.doctor_name, specialization: r.specialization },
  patient: { id: r.patient_id, name: r.patient_name },
});

async function detail(r) {
  const today = nowInClinic().date;
  const items = await rxRepo.items(r.id);
  return {
    ...summary(r),
    updatedAt: r.updated_at,
    visitTime: trimSeconds(r.slot_time),
    doctor: { id: r.doctor_id, name: r.doctor_name, specialization: r.specialization, qualifications: r.qualifications },
    patient: { id: r.patient_id, name: r.patient_name, age: r.age, gender: r.gender, bloodGroup: r.blood_group, allergies: r.allergies },
    items: items.map((i) => ({
      id: i.id, dose: i.dose, frequency: i.frequency, duration: i.duration, quantity: i.quantity,
      medicine: toMedicine({ id: i.medicine_id, name: i.name, category: i.category, description: i.description,
        price: i.price, stock: i.stock, expiry_date: i.expiry_date, is_active: i.is_active }, today),
    })),
  };
}

/** Every listed medicine must exist, be active (not soft-deleted) and not be expired. */
async function assertPrescribable(items, client) {
  const found = await medRepo.findByIds(items.map((i) => i.medicineId), client);
  const today = nowInClinic().date;
  const byId = new Map(found.map((m) => [m.id, m]));
  const errors = [];
  items.forEach((it, idx) => {
    const m = byId.get(it.medicineId);
    if (!m || !m.is_active) errors.push({ field: `items.${idx}.medicineId`, message: 'This medicine is not available' });
    else if (m.expiry_date < today) errors.push({ field: `items.${idx}.medicineId`, message: `${m.name} has expired and cannot be prescribed` });
  });
  if (errors.length) throw AppError.badRequest('Some medicines cannot be prescribed', errors);
}

async function create(user, { appointmentId, notes, items }) {
  const { doctorId } = await scopeFor(user);
  // R5: the appointment must exist AND belong to this doctor. Anyone else's looks like "not found".
  const appt = await apptRepo.findScoped(appointmentId, { doctorId });
  if (!appt) throw AppError.notFound('Appointment not found');
  if (appt.status !== 'COMPLETED') {
    throw AppError.badRequest('Mark the visit as completed before writing a prescription');
  }
  if (appt.prescription_id) {
    throw AppError.conflict('This visit already has a prescription. Edit it instead.');
  }

  let id;
  try {
    id = await withTransaction(async (client) => {
      await assertPrescribable(items, client);
      // doctor_id / patient_id come from the appointment row, never from the request
      const rxId = await rxRepo.insert(client, { appointmentId, doctorId: appt.doctor_id, patientId: appt.patient_id, notes });
      await rxRepo.insertItems(client, rxId, items);
      return rxId;
    });
  } catch (err) {
    // two tabs saving at once: the UNIQUE(appointment_id) constraint lets only one through
    if (err.code === '23505') throw AppError.conflict('This visit already has a prescription. Edit it instead.');
    throw err;
  }
  return detail(await rxRepo.findScoped(id, { doctorId }));
}

async function update(user, id, { notes, items }) {
  const scope = await scopeFor(user);
  await withTransaction(async (client) => {
    if (!(await rxRepo.lockScoped(client, id, scope))) throw AppError.notFound('Prescription not found');
    await assertPrescribable(items, client);
    await rxRepo.replaceItems(client, id, notes, items);
  });
  return detail(await rxRepo.findScoped(id, scope));
}

async function list(user, { q, page = 1, limit = 10 }) {
  const scope = await scopeFor(user);
  const { rows, total } = await rxRepo.list(scope, { q, limit, offset: (page - 1) * limit });
  return {
    data: rows.map(summary),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

async function getOne(user, id) {
  const row = await rxRepo.findScoped(id, await scopeFor(user));
  if (!row) throw AppError.notFound('Prescription not found');
  return detail(row);
}

module.exports = { create, update, list, getOne };
