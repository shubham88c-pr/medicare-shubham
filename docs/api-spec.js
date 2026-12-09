'use strict';
// The single source of truth for the API documentation.
// `npm run docs:api` (in backend/) turns this into docs/API.md and the Postman collection, and
// backend/tests/docs.test.js checks that every endpoint here exists in the app with the same
// role rules, and that the app has no endpoint missing from this file.
//
// roles: 'PUBLIC' (no token), 'ANY' (any signed-in user) or a list of roles.

const P = 'PATIENT'; const D = 'DOCTOR'; const PH = 'PHARMACIST'; const A = 'ADMIN';

const sections = [
  {
    name: 'System',
    endpoints: [
      { method: 'GET', path: '/health', roles: 'PUBLIC', summary: 'Liveness check. Also reports whether the database answers.', response: '`200 { status, database, databaseName, serverTime }`' },
      { method: 'GET', path: '/meta', roles: 'PUBLIC', summary: "The clinic's timezone and current date/time, so date pickers agree with the server's \"today\".", response: '`200 { timezone, today, time }`' },
    ],
  },
  {
    name: 'Auth',
    endpoints: [
      { method: 'POST', path: '/auth/register', roles: 'PUBLIC', summary: 'Public registration. Always creates a **PATIENT**; a `role` in the body is ignored.', body: { name: 'Ravi Kumar', email: 'ravi@example.com', phone: '9876543210', password: 'ravi1234' }, response: '`201 { user, token }`', errors: '400 validation, 409 email already registered' },
      { method: 'POST', path: '/auth/login', roles: 'PUBLIC', summary: 'Sign in. `role` is optional: the role card chosen on the login screen, checked after the password.', body: { email: 'priya@medicare.in', password: 'patient123', role: 'PATIENT' }, response: '`200 { user, token }` (JWT with id, email, role)', errors: '400 validation, 401 wrong email or password, 403 deactivated account or wrong role card, 429 too many attempts' },
      { method: 'GET', path: '/auth/me', roles: 'ANY', summary: 'The signed-in user (reloaded from the database on every request).', response: '`200 { user }`' },
      { method: 'PATCH', path: '/auth/password', roles: 'ANY', summary: 'Change your own password.', body: { currentPassword: 'patient123', newPassword: 'patient456' }, response: '`200 { message }`', errors: '400 validation or wrong current password' },
      { method: 'GET', path: '/profile', roles: 'ANY', summary: 'Your account plus your patient or doctor profile.', response: '`200 { user }`' },
      { method: 'PUT', path: '/profile', roles: 'ANY', summary: 'Edit your own profile. Patients: health details. Doctors: specialization, fee, bio, timings. Pharmacists and admins: name and phone only. Role, email and status cannot be changed here.', body: { name: 'Priya Patel', phone: '9811122233', age: 29, gender: 'FEMALE', bloodGroup: 'B+', allergies: 'Penicillin', address: 'Delhi', emergencyContact: '9822233344' }, response: '`200 { user, appointmentsOutsideNewTimings? }` (the count is returned for doctors who change timings)', errors: '400 validation' },
    ],
  },
  {
    name: 'Doctors',
    endpoints: [
      { method: 'GET', path: '/doctors', roles: [P, A], summary: 'Search doctors. Deactivated doctors never appear.', query: { q: 'fever', specialization: 'Cardiologist', minExperience: 5, minRating: 4, minFee: 300, maxFee: 900, availability: 'today | tomorrow', sort: 'rating | fee_asc | fee_desc | experience', page: 1, limit: 10 }, notes: '`q` matches name, specialization or a symptom ("fever" finds the General Physician). Case-insensitive, partial.', response: '`200 { data: [doctor + nextAvailable], pagination }`' },
      { method: 'GET', path: '/doctors/specializations', roles: [P, A], summary: 'Specializations that have at least one bookable doctor (for the filter chips).', response: '`200 { data: [{ name, doctors }] }`' },
      { method: 'GET', path: '/doctors/:id', roles: [P, A], summary: 'Doctor profile with timings, weekly off days, next slot and recent reviews.', response: '`200` doctor object', errors: '404 unknown or deactivated doctor' },
      { method: 'GET', path: '/doctors/:id/slots', roles: [P, A], summary: 'Live slots for one date. Each slot is `AVAILABLE`, `BOOKED` or `PAST`. A day off returns `dayOff: true` and no slots.', query: { date: '2026-12-15' }, response: '`200 { doctorId, date, dayOff, slotMinutes, slots: [{ time, status }] }`', errors: '400 past date, date more than 60 days ahead or malformed; 404 doctor' },
      { method: 'GET', path: '/doctors/:id/availability', roles: [P, A], summary: 'Per-day summary for the booking calendar.', query: { from: '2026-12-08', days: 30 }, response: '`200 { doctorId, days: [{ date, working, freeSlots }] }`' },
    ],
  },
  {
    name: 'Appointments',
    endpoints: [
      { method: 'POST', path: '/appointments', roles: [P, A], summary: 'Book a slot. A patient books for themselves (any `patientId` is ignored). An admin must send `patientId`.', body: { doctorId: 1, date: '2026-12-15', time: '10:00', reason: 'Chest pain since 2 days' }, response: '`201 { appointment }`', errors: '400 past, off-day or invalid slot; 404 doctor unavailable; **409 slot already booked** or the patient already has an appointment at that time' },
      { method: 'GET', path: '/appointments/mine', roles: [P], summary: 'Your appointments. `view`: upcoming (confirmed and in the future), past, all.', query: { view: 'upcoming | past | all', status: 'CONFIRMED', q: 'search', page: 1, limit: 10 }, response: '`200 { data, pagination }`' },
      { method: 'GET', path: '/appointments', roles: [D, A], summary: 'Doctor: your own appointments. Admin: all appointments, optionally for one `doctorId`.', query: { view: 'all', status: 'COMPLETED', doctorId: 1, date: '2026-12-08', q: 'search', page: 1, limit: 10 }, response: '`200 { data, pagination }`' },
      { method: 'GET', path: '/appointments/queue', roles: [D], summary: "The doctor's queue for a day (default today), in slot order, with a summary.", query: { date: '2026-12-08' }, response: '`200 { date, summary, data }`' },
      { method: 'GET', path: '/appointments/stats', roles: [D], summary: "Numbers for the doctor's dashboard cards.", response: '`200 { todayTotal, todayPending, todayCompleted, nextSevenDays, patientsSeen, rating, reviewCount }`' },
      { method: 'GET', path: '/appointments/:id', roles: [P, D, A], summary: 'One appointment. Someone else\'s appointment looks like it does not exist.', response: '`200 { appointment }`', errors: '404' },
      { method: 'PATCH', path: '/appointments/:id/cancel', roles: [P, A], summary: 'Cancel a future confirmed appointment and release the slot.', response: '`200 { appointment }`', errors: '400 completed, cancelled, missed or already past; 404' },
      { method: 'PATCH', path: '/appointments/:id/reschedule', roles: [P, A], summary: 'Move a future confirmed appointment to another valid free slot of the same doctor.', body: { date: '2026-12-16', time: '11:00' }, response: '`200 { appointment }`', errors: '400 invalid slot or same slot; 404; 409 slot taken' },
      { method: 'PATCH', path: '/appointments/:id/status', roles: [D, A], summary: 'Mark a visit COMPLETED or NO_SHOW. Doctors: own patients only. Only CONFIRMED visits that are not on a later day.', body: { status: 'COMPLETED' }, response: '`200 { appointment }`', errors: '400 wrong state or future day; 404' },
    ],
  },
  {
    name: 'Prescriptions',
    endpoints: [
      { method: 'POST', path: '/prescriptions', roles: [D], summary: 'Write the prescription for a COMPLETED visit of your own patient. One per visit.', body: { appointmentId: 4, notes: 'Drink warm water.', items: [{ medicineId: 1, dose: '1 tab', frequency: 'Twice daily', duration: '5 days', quantity: 10 }] }, response: '`201 { prescription }`', errors: '400 validation, visit not completed, expired or inactive medicine; 404 not your appointment; 409 already has a prescription' },
      { method: 'PUT', path: '/prescriptions/:id', roles: [D], summary: 'Replace advice and medicines of your own prescription (all or nothing).', body: { notes: 'Updated advice', items: [{ medicineId: 1, dose: '1 tab', frequency: 'Once daily', duration: '3 days', quantity: 3 }] }, response: '`200 { prescription }`', errors: '400; 404' },
      { method: 'GET', path: '/prescriptions', roles: [P, D, A], summary: 'Patient: own. Doctor: ones you wrote. Admin: all (read only).', query: { q: 'medicine, patient or doctor', page: 1, limit: 10 }, response: '`200 { data, pagination }`' },
      { method: 'GET', path: '/prescriptions/:id', roles: [P, D, A], summary: 'Full prescription with medicines, doses, prices and whether each can be ordered.', response: '`200 { prescription }`', errors: '404' },
    ],
  },
  {
    name: 'Pharmacy',
    endpoints: [
      { method: 'GET', path: '/medicines', roles: 'ANY', summary: 'The medicine master list with live stock status (`IN_STOCK`, `LOW_STOCK` under 10, `OUT_OF_STOCK`) and expiry flags. Deactivated medicines are hidden except for pharmacists/admins who pass `includeInactive=true`.', query: { q: 'para', category: 'Analgesic', stock: 'in | low | out | expired', ids: '1,2,3', includeInactive: 'true', page: 1, limit: 12 }, response: '`200 { data, pagination }`' },
      { method: 'GET', path: '/medicines/categories', roles: 'ANY', summary: 'Distinct categories of active medicines.', response: '`200 { data: [string] }`' },
      { method: 'POST', path: '/medicines', roles: [PH, A], summary: 'Add a medicine.', body: { name: 'Cough Syrup 100ml', category: 'Cough & Cold', description: 'For dry cough', price: 85.5, stock: 30, expiryDate: '2030-01-01' }, response: '`201 { medicine }`', errors: '400 validation (negative price/stock, past expiry); 409 duplicate name' },
      { method: 'PUT', path: '/medicines/:id', roles: [PH, A], summary: 'Edit a medicine, or reactivate it with `isActive: true`.', body: { name: 'Cough Syrup 100ml', category: 'Cough & Cold', description: '', price: 90, stock: 25, expiryDate: '2030-01-01', isActive: true }, response: '`200 { medicine }`', errors: '400; 404; 409' },
      { method: 'DELETE', path: '/medicines/:id', roles: [PH, A], summary: 'Soft delete (deactivate). History keeps pointing at the row.', response: '`204`', errors: '404' },
      { method: 'POST', path: '/medicines/:id/restock', roles: [PH, A], summary: 'Add units to the stock atomically.', body: { quantity: 25 }, response: '`200 { medicine }`', errors: '400; 404' },
      { method: 'POST', path: '/orders', roles: [P], summary: 'Place an order. One transaction locks the medicine rows, checks stock and expiry, subtracts stock and writes the order. Prices come from the database.', body: { items: [{ medicineId: 1, quantity: 2 }, { medicineId: 6, quantity: 1 }], prescriptionId: 1 }, response: '`201 { order }`', errors: '**400 `Only 3 left in stock for X`**, `X is out of stock`, `X has expired and cannot be ordered` (nothing is changed); 404 prescription not yours' },
      { method: 'GET', path: '/orders/mine', roles: [P], summary: 'Your orders.', query: { status: 'PENDING | DELIVERED | CANCELLED', page: 1, limit: 10 }, response: '`200 { data, pagination }`' },
      { method: 'GET', path: '/orders/:id', roles: [P, PH, A], summary: 'One order with its lines. Patients: own only.', response: '`200 { order }`', errors: '404' },
      { method: 'PATCH', path: '/orders/:id/cancel', roles: [P, PH, A], summary: 'Cancel a PENDING order and return the stock (once).', response: '`200 { order }`', errors: '400 delivered or already cancelled; 404' },
      { method: 'GET', path: '/pharmacy/dashboard', roles: [PH, A], summary: 'Pharmacist dashboard: counts, low-stock and expired alerts, pending orders.', response: '`200 { kpis, stockAlerts, expiredMedicines, pendingOrders }`' },
      { method: 'GET', path: '/pharmacy/orders', roles: [PH, A], summary: 'All orders. Search by patient name or order number.', query: { status: 'PENDING', q: 'priya or #2', page: 1, limit: 10 }, response: '`200 { data, pagination }`' },
      { method: 'PATCH', path: '/pharmacy/orders/:id/fulfil', roles: [PH, A], summary: 'Pending to Delivered.', response: '`200 { order }`', errors: '404; 409 not pending' },
    ],
  },
  {
    name: 'Lab',
    endpoints: [
      { method: 'GET', path: '/lab-tests', roles: 'ANY', summary: 'The lab test catalogue.', query: { q: 'thyroid', page: 1, limit: 20 }, response: '`200 { data, pagination }`' },
      { method: 'POST', path: '/lab-bookings', roles: [P, D], summary: 'Patient: book for yourself. Doctor: order for the patient of one of your own visits (`appointmentId` required).', body: { labTestId: 1, bookingDate: '2026-12-09' }, response: '`201 { booking }`', errors: '400 past/too-far date, missing visit; 404 test or visit; 409 same test already booked that day' },
      { method: 'GET', path: '/lab-bookings', roles: [P, D, A], summary: 'Patient: own. Doctor: tests you ordered. Admin: all.', query: { status: 'BOOKED | SAMPLE_COLLECTED | REPORT_READY', q: 'test or patient', page: 1, limit: 10 }, response: '`200 { data, pagination }`' },
      { method: 'PATCH', path: '/lab-bookings/:id/status', roles: [A], summary: 'Move a booking forward one step: BOOKED, then SAMPLE_COLLECTED, then REPORT_READY.', body: { status: 'SAMPLE_COLLECTED' }, response: '`200 { booking }`', errors: '400 step skipped or repeated; 404' },
      { method: 'GET', path: '/lab-bookings/:id/report', roles: [P, D, A], summary: 'Download the (simulated) report as a PDF once the booking is REPORT_READY.', response: '`200 application/pdf`', errors: '404; 409 report not ready' },
      { method: 'POST', path: '/reviews', roles: [P], summary: 'Review a COMPLETED visit once. The doctor\'s rating is recomputed from the real reviews.', body: { appointmentId: 5, rating: 5, comment: 'Clear explanation' }, response: '`201 { review }`', errors: '400 visit not completed or rating outside 1 to 5; 404; 409 already reviewed' },
      { method: 'GET', path: '/patients/me/dashboard', roles: [P], summary: 'Patient dashboard: KPIs, next appointment, recent visits and notifications (all derived from real data).', response: '`200 { kpis, nextAppointment, recentVisits, notifications }`' },
    ],
  },
  {
    name: 'Admin',
    endpoints: [
      { method: 'GET', path: '/admin/dashboard', roles: [A], summary: 'KPIs, chart data (7-day appointments, patients by department, 7-day revenue) and tables.', response: '`200 { kpis, charts, latestAppointments, lowStock, recentRegistrations }`' },
      { method: 'GET', path: '/admin/users', roles: [A], summary: 'List accounts with role, status and search filters.', query: { role: 'DOCTOR', status: 'active | inactive', q: 'name, email, phone', page: 1, limit: 10 }, response: '`200 { data, pagination }`' },
      { method: 'POST', path: '/admin/doctors', roles: [A], summary: 'Create a doctor account and profile (this is how doctors are created). Default timings Mon to Fri unless `timings` is sent.', body: { name: 'Dr. Sunita Verma', email: 'dr.verma@medicare.in', password: 'doctor123', phone: '9876500001', specialization: 'Gynecologist', qualifications: 'MBBS, MS', experienceYears: 10, consultationFee: 750, bio: 'Women\'s health' }, response: '`201 { user }`', errors: '400; 409 email exists' },
      { method: 'PUT', path: '/admin/doctors/:id', roles: [A], summary: 'Edit a doctor. `:id` is the **user** id.', body: { name: 'Dr. Sunita Verma', phone: '9876500001', specialization: 'Gynecologist', qualifications: 'MBBS, MS', experienceYears: 11, consultationFee: 800, bio: null }, response: '`200 { user }`', errors: '400; 404' },
      { method: 'POST', path: '/admin/patients', roles: [A], summary: 'Create a patient account.', body: { name: 'Meena Rao', email: 'meena@example.com', password: 'meena123', phone: '9876500002', age: 41, gender: 'FEMALE', bloodGroup: 'A+' }, response: '`201 { user }`', errors: '400; 409' },
      { method: 'PUT', path: '/admin/patients/:id', roles: [A], summary: 'Edit a patient. `:id` is the **user** id.', body: { name: 'Meena Rao', phone: '9876500002', age: 42 }, response: '`200 { user }`', errors: '400; 404' },
      { method: 'POST', path: '/admin/staff', roles: [A], summary: 'Create a PHARMACIST or ADMIN account.', body: { name: 'Pharmacy Lead', email: 'lead@medicare.in', password: 'lead1234', role: 'PHARMACIST' }, response: '`201 { user }`', errors: '400; 409' },
      { method: 'PATCH', path: '/admin/users/:id/status', roles: [A], summary: 'Activate or deactivate any account (not your own). Deactivating a doctor also hides them from search; existing appointments stay. Sessions stop working immediately.', body: { active: false }, response: '`200 { user, affectedUpcomingAppointments? }`', errors: '400 own account; 404' },
      { method: 'GET', path: '/admin/search', roles: [A], summary: 'Search people, appointments, medicines, orders and prescriptions at once.', query: { q: 'priya' }, response: '`200 { users, appointments, medicines, orders, prescriptions }`' },
      { method: 'GET', path: '/admin/export/:type', roles: [A], summary: 'CSV export. `type`: appointments, patients, doctors, orders, medicines. Cells that start with `=`, `+`, `-` or `@` are neutralised against CSV injection.', response: '`200 text/csv`', errors: '400 unknown type' },
    ],
  },
];

module.exports = { sections };
