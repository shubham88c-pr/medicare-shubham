'use strict';
const AppError = require('../utils/AppError');
const profiles = require('../repositories/profileRepository');
const dashRepo = require('../repositories/patientDashboardRepository');
const apptRepo = require('../repositories/appointmentRepository');
const apptService = require('./appointmentService');
const { nowInClinic, addDays } = require('../utils/dates');

/**
 * The notification bell is built from real data, not stored messages:
 * appointments in the next two days, lab reports that are ready, and orders still being prepared.
 */
async function buildNotifications(patientId, upcoming, now) {
  const items = [];
  const horizon = addDays(now.date, 1);
  for (const a of upcoming) {
    if (a.date <= horizon) {
      const when = a.date === now.date ? 'today' : 'tomorrow';
      items.push({ type: 'APPOINTMENT', message: `Appointment with ${a.doctor.name} ${when} at ${a.time}`, link: '/patient/appointments' });
    }
  }
  for (const r of await dashRepo.readyReports(patientId, 3)) {
    items.push({ type: 'LAB', message: `Your ${r.name} report is ready`, link: '/patient/lab' });
  }
  for (const o of await dashRepo.pendingOrders(patientId, 3)) {
    items.push({ type: 'ORDER', message: `Order #${o.id} is being prepared`, link: '/patient/orders' });
  }
  return items.slice(0, 6);
}

async function get(user) {
  const patientId = await profiles.patientIdForUser(user.id);
  if (!patientId) throw AppError.forbidden('No patient profile found for this account');
  const now = nowInClinic();

  const [c, upcomingPage, pastPage] = await Promise.all([
    dashRepo.counts(patientId, now),
    apptRepo.list({ patientId }, { view: 'upcoming', limit: 5, offset: 0, now }),
    apptRepo.list({ patientId }, { view: 'past', limit: 5, offset: 0, now }),
  ]);
  const upcoming = upcomingPage.rows.map((a) => apptService.toAppointment(a, now));
  const notifications = await buildNotifications(patientId, upcoming, now);

  return {
    greetingName: user.name,
    kpis: {
      upcomingAppointments: c.upcoming,
      activePrescriptions: c.active_prescriptions,
      labReportsReady: c.lab_reports_ready,
      medicineSpendThisMonth: c.medicine_spend,
    },
    nextAppointment: upcoming[0] || null,
    recentVisits: pastPage.rows.map((a) => apptService.toAppointment(a, now)),
    notifications: { count: notifications.length, items: notifications },
  };
}

module.exports = { get };
