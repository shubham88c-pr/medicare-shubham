// Instant feedback while typing. These mirror the backend rules, but the backend is the
// one that enforces them: anything that passes here is checked again on the server.
export const validateName = (v) =>
  v.trim().length < 2 ? 'Name must be at least 2 characters' : v.trim().length > 100 ? 'Name is too long' : '';

export const validateEmail = (v) => {
  const s = v.trim();
  if (!s) return 'Email is required';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? '' : 'Enter a valid email address';
};

export const validatePhone = (v) =>
  /^[6-9]\d{9}$/.test(v.trim()) ? '' : 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9';

export const validateNewPassword = (v) => {
  if (v.length < 6) return 'Password must be at least 6 characters';
  if (v.length > 72) return 'Password must be at most 72 characters';
  if (!/[A-Za-z]/.test(v)) return 'Password must include at least one letter';
  if (!/\d/.test(v)) return 'Password must include at least one number';
  return '';
};
