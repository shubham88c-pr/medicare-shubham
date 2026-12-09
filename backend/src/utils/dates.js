'use strict';
// Small date helpers. Dates travel as 'YYYY-MM-DD' strings and times as 'HH:MM'.
// We never build a JS Date from a bare date string in local time, because that is
// how "off by one day" bugs appear when the server and the clinic are in different zones.
const env = require('../config/env');

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** The current date and time as the clinic sees it (APP_TIMEZONE), not the server's zone. */
function nowInClinic() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: env.APP_TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

/** Strict check: '2026-02-30' looks like a date but is not one. */
function isValidDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
}

function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 'mon', 'tue', ... for a date string. */
function weekdayKey(dateStr) {
  return WEEKDAYS[new Date(`${dateStr}T00:00:00Z`).getUTCDay()];
}

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const fromMinutes = (mins) =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** Postgres gives TIME as 'HH:MM:SS'. The API uses 'HH:MM'. */
const trimSeconds = (t) => String(t).slice(0, 5);

module.exports = { WEEKDAYS, nowInClinic, isValidDate, addDays, weekdayKey, toMinutes, fromMinutes, trimSeconds };
