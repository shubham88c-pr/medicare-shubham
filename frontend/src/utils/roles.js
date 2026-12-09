// Where each role lands after signing in. This is UI routing only; the backend
// independently enforces what each role may actually do.
export const ROLE_HOME = {
  PATIENT: '/patient',
  DOCTOR: '/doctor',
  PHARMACIST: '/pharmacy',
  ADMIN: '/admin',
};

export const ROLE_LABEL = {
  PATIENT: 'Patient',
  DOCTOR: 'Doctor',
  PHARMACIST: 'Pharmacist',
  ADMIN: 'Admin',
};
