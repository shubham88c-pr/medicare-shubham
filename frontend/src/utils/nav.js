// Sidebar links per role. Only screens that exist are listed here.
export const NAV = {
  PATIENT: [
    { to: '/patient', label: 'Dashboard', end: true },
    { to: '/patient/appointments', label: 'My Appointments' },
    { to: '/patient/doctors', label: 'Find Doctors' },
    { to: '/patient/prescriptions', label: 'Prescriptions' },
    { to: '/patient/lab', label: 'Lab Tests' },
    { to: '/patient/pharmacy', label: 'Pharmacy' },
    { to: '/patient/orders', label: 'My Orders' },
    { to: '/profile', label: 'Profile' },
  ],
  DOCTOR: [
    { to: '/doctor', label: "Today's Queue", end: true },
    { to: '/doctor/appointments', label: 'Appointments' },
    { to: '/doctor/prescriptions', label: 'Prescriptions' },
    { to: '/doctor/lab', label: 'Lab Orders' },
    { to: '/profile', label: 'Profile' },
  ],
  PHARMACIST: [
    { to: '/pharmacy', label: 'Dashboard', end: true },
    { to: '/pharmacy/medicines', label: 'Medicines' },
    { to: '/pharmacy/orders', label: 'Orders' },
    { to: '/profile', label: 'Profile' },
  ],
  ADMIN: [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/doctors', label: 'Doctors' },
    { to: '/admin/patients', label: 'Patients' },
    { to: '/admin/staff', label: 'Staff' },
    { to: '/admin/appointments', label: 'Appointments' },
    { to: '/admin/prescriptions', label: 'Prescriptions' },
    { to: '/admin/lab', label: 'Lab Tests' },
    { to: '/admin/orders', label: 'Orders' },
    { to: '/admin/medicines', label: 'Medicines' },
    { to: '/profile', label: 'Profile' },
  ],
};
