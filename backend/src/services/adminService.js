'use strict';
const bcrypt = require('bcrypt');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../config/db');
const repo = require('../repositories/adminRepository');
const medRepo = require('../repositories/medicineRepository');
const { toMedicine } = require('./medicineView');
const { toCsv } = require('../utils/csv');
const { nowInClinic, addDays, trimSeconds } = require('../utils/dates');

const BCRYPT_COST = 10;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayLabel = (date) => DAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()];

async function dashboard() {
  const today = nowInClinic().date;
  const [k, week, byDept, revenue, regs, latest, pharmacy] = await Promise.all([
    repo.kpis(today),
    repo.appointmentsLastDays(today, 7),
    repo.patientsByDepartment(),
    repo.revenueLastDays(today, 7),
    repo.recentRegistrations(8),
    repo.latestAppointments(8),
    medRepo.pharmacyOverview(today),
  ]);
  return {
    kpis: {
      totalPatients: k.patients,
      newPatientsThisWeek: k.new_patients_week,
      doctors: k.doctors,
      departments: k.departments,
      todaysAppointments: k.today_appointments,
      totalAppointments: k.total_appointments,
      revenue: {
        total: k.consultation_total + k.medicine_total,
        consultations: k.consultation_total,
        medicines: k.medicine_total,
        thisMonth: k.consultation_month + k.medicine_month,
      },
    },
    charts: {
      appointmentsLast7Days: week.map((r) => ({ date: r.date, label: dayLabel(r.date), count: r.count })),
      patientsByDepartment: byDept.map((r) => ({ department: r.department, patients: r.patients })),
      revenueLast7Days: revenue.map((r) => ({
        date: r.date, label: dayLabel(r.date), consultations: r.consultations, medicines: r.medicines, total: r.consultations + r.medicines,
      })),
    },
    latestAppointments: latest.map((a) => ({
      id: a.id, date: a.appointment_date, time: trimSeconds(a.slot_time), status: a.status,
      patient: a.patient_name, doctor: a.doctor_name, specialization: a.specialization,
    })),
    lowStock: pharmacy.alerts.map((m) => toMedicine(m, today)),
    recentRegistrations: regs.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.created_at })),
  };
}

// ---------- users ----------
const toUser = (r) => ({
  id: r.id, name: r.name, email: r.email, phone: r.phone, role: r.role, isActive: r.is_active, createdAt: r.created_at,
  doctor: r.doctor_id ? {
    id: r.doctor_id, specialization: r.specialization, qualifications: r.qualifications, experienceYears: r.experience_years,
    consultationFee: r.consultation_fee, bio: r.bio, timings: r.timings, isAvailable: r.is_available, rating: Number(r.rating),
  } : null,
  patient: r.patient_id ? {
    id: r.patient_id, age: r.age, gender: r.gender, bloodGroup: r.blood_group, address: r.address,
    allergies: r.allergies, emergencyContact: r.emergency_contact,
  } : null,
});

async function listUsers({ role, q, status, page = 1, limit = 10 }) {
  const { rows, total } = await repo.listUsers({
    role, q, active: status ? status === 'active' : undefined, limit, offset: (page - 1) * limit,
  });
  return { data: rows.map(toUser), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

const duplicateEmail = (err) => (err.code === '23505' && /email/.test(err.constraint || '') ? AppError.conflict('An account with this email already exists', [{ field: 'email', message: 'Email already registered' }]) : err);

async function createAccount(role, body, insertProfile) {
  const passwordHash = await bcrypt.hash(body.password, BCRYPT_COST);
  try {
    const id = await withTransaction(async (client) => {
      const userId = await repo.insertUser(client, { name: body.name, email: body.email, passwordHash, phone: body.phone, role });
      if (insertProfile) await insertProfile(client, userId);
      return userId;
    });
    return toUser(await repo.findUser(id));
  } catch (err) { throw duplicateEmail(err); }
}

const createDoctor = (body) => createAccount('DOCTOR', body, (c, userId) => repo.insertDoctor(c, userId, body));
const createPatient = (body) => createAccount('PATIENT', body, (c, userId) => repo.insertPatient(c, userId, body));
const createStaff = (body) => createAccount(body.role, body, null);

/** `id` is the USER id for every admin user endpoint. */
async function updateAccount(id, role, body, updateProfile) {
  const existing = await repo.findUser(id);
  if (!existing || existing.role !== role) throw AppError.notFound(`${role === 'DOCTOR' ? 'Doctor' : 'Patient'} not found`);
  await withTransaction(async (client) => {
    await repo.updateUserBasics(client, id, body);
    await updateProfile(client);
  });
  return toUser(await repo.findUser(id));
}
const updateDoctor = (id, body) => updateAccount(id, 'DOCTOR', body, (c) => repo.updateDoctor(c, id, body));
const updatePatient = (id, body) => updateAccount(id, 'PATIENT', body, (c) => repo.updatePatient(c, id, body));

/** Activate / deactivate. A doctor's hidden-from-search flag follows the account. */
async function setActive(actor, id, active) {
  if (actor.id === id) throw AppError.badRequest('You cannot change the status of your own account');
  const target = await repo.findUser(id);
  if (!target) throw AppError.notFound('User not found');
  await withTransaction((client) => repo.setActive(client, id, active));
  const result = { user: toUser(await repo.findUser(id)) };
  if (target.role === 'DOCTOR' && !active) {
    // existing bookings are kept (history), the admin is told so the clinic can contact those patients
    result.affectedUpcomingAppointments = await repo.upcomingConfirmedForDoctorUser(id, nowInClinic().date);
  }
  return result;
}

const search = (q) => repo.search(q).then((r) => ({
  users: r.users, appointments: r.appointments.map((a) => ({ id: a.id, date: a.appointment_date, status: a.status, patient: a.patient_name, doctor: a.doctor_name })),
  medicines: r.medicines, orders: r.orders.map((o) => ({ id: o.id, status: o.status, total: o.total_amount, patient: o.patient_name })),
  prescriptions: r.prescriptions.map((x) => ({ id: x.id, patient: x.patient_name, doctor: x.doctor_name })),
}));

const COLUMNS = {
  appointments: [['ID', (r) => r.id], ['Date', (r) => r.appointment_date], ['Time', (r) => trimSeconds(r.slot_time)], ['Status', (r) => r.status], ['Fee', (r) => r.fee], ['Patient', (r) => r.patient], ['Doctor', (r) => r.doctor], ['Specialization', (r) => r.specialization], ['Reason', (r) => r.reason]],
  patients: [['ID', (r) => r.id], ['Name', (r) => r.name], ['Email', (r) => r.email], ['Phone', (r) => r.phone], ['Age', (r) => r.age], ['Gender', (r) => r.gender], ['Blood group', (r) => r.blood_group], ['Active', (r) => r.is_active], ['Registered', (r) => r.created_at]],
  doctors: [['ID', (r) => r.id], ['Name', (r) => r.name], ['Email', (r) => r.email], ['Phone', (r) => r.phone], ['Specialization', (r) => r.specialization], ['Experience (yrs)', (r) => r.experience_years], ['Fee', (r) => r.consultation_fee], ['Rating', (r) => r.rating], ['Available', (r) => r.is_available], ['Active', (r) => r.is_active]],
  orders: [['Order', (r) => r.id], ['Status', (r) => r.status], ['Total', (r) => r.total_amount], ['Placed', (r) => r.created_at], ['Patient', (r) => r.patient]],
  medicines: [['ID', (r) => r.id], ['Name', (r) => r.name], ['Category', (r) => r.category], ['Price', (r) => r.price], ['Stock', (r) => r.stock], ['Expiry', (r) => r.expiry_date], ['Active', (r) => r.is_active]],
};
async function exportCsv(type) {
  const rows = await repo.exportRows(type);
  return toCsv(COLUMNS[type].map(([header, value]) => ({ header, value })), rows);
}

module.exports = { toUser, dashboard, listUsers, createDoctor, createPatient, createStaff, updateDoctor, updatePatient, setActive, search, exportCsv };
