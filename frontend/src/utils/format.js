// Display helpers. The API sends dates as 'YYYY-MM-DD' and times as 'HH:MM';
// they are formatted here for people. Nothing in this file is business data.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Build a Date at local midnight from a 'YYYY-MM-DD' string. new Date('2026-12-07') would be
// read as UTC and can show the previous day in some timezones.
export const parseDate = (str) => {
  // A full timestamp ('2026-12-07T19:30:00.000Z') is an instant in time: show it in the viewer's own day.
  if (String(str).includes('T')) {
    const t = new Date(str);
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }
  const [y, m, d] = String(str).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const toDateString = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// "Today" is the CLINIC's today (the server tells us its timezone at start-up), not the device's,
// so the date pickers agree with the backend's booking rules wherever the visitor is.
let clinicTimezone = null;
export const setClinicTimezone = (tz) => { clinicTimezone = tz; };
export const todayString = () => (clinicTimezone
  ? new Intl.DateTimeFormat('en-CA', { timeZone: clinicTimezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  : toDateString(new Date()));

export const addDaysTo = (str, n) => {
  const d = parseDate(str);
  d.setDate(d.getDate() + n);
  return toDateString(d);
};

/** '5 Dec 2026' */
export const formatDate = (str) => {
  const d = parseDate(str);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** 'Fri, 5 Dec' */
export const formatDateShort = (str) => {
  const d = parseDate(str);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

/** '14:30' or '14:30:00' -> '2:30 PM' */
export const formatTime = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${suffix}`;
};

/** 'Today 10:00 AM', 'Tomorrow 9:30 AM' or 'Mon, 14 Dec 10:00 AM' */
export const formatSlot = (slot) => {
  if (!slot) return 'No slots soon';
  const today = todayString();
  let day = formatDateShort(slot.date);
  if (slot.date === today) day = 'Today';
  else if (slot.date === addDaysTo(today, 1)) day = 'Tomorrow';
  return `${day} ${formatTime(slot.time)}`;
};

export const formatMoney = (n) =>
  `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const initials = (name) =>
  name.replace(/^Dr\.?\s+/i, '').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export const WEEKDAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const WEEKDAY_NAME = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
