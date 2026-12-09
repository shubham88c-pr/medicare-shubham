'use strict';
// Turns a doctor's weekly timings into bookable slots. This is pure logic with no
// database access, so it is easy to test and the booking code can reuse it.
//
// timings looks like:
//   { slotMinutes: 30, weekly: { mon: [["10:00","13:00"],["14:00","17:00"]], sun: [] } }
// A weekday that is missing or has an empty list is the doctor's weekly off.
const { weekdayKey, addDays, toMinutes, fromMinutes } = require('../utils/dates');

// Patients can book at most this far ahead.
const MAX_ADVANCE_DAYS = 60;

/** Every slot start time ('HH:MM') the doctor works on this date, ignoring bookings. */
function workingSlots(timings, date) {
  const ranges = (timings && timings.weekly && timings.weekly[weekdayKey(date)]) || [];
  const step = (timings && timings.slotMinutes) || 30;
  const out = [];
  for (const [start, end] of ranges) {
    // a slot must finish before the range ends
    for (let m = toMinutes(start); m + step <= toMinutes(end); m += step) out.push(fromMinutes(m));
  }
  return out;
}

const isPast = (date, time, now) => date < now.date || (date === now.date && time <= now.time);

/**
 * One day's slots with a status each: AVAILABLE, BOOKED or PAST.
 * `booked` is a Set of 'HH:MM' strings already taken on that date.
 */
function buildDay(timings, date, booked, now) {
  const times = workingSlots(timings, date);
  return {
    date,
    dayOff: times.length === 0,
    slots: times.map((time) => {
      let status = 'AVAILABLE';
      if (isPast(date, time, now)) status = 'PAST';
      else if (booked.has(time)) status = 'BOOKED';
      return { time, status };
    }),
  };
}

/** Is this exact slot one a patient may book right now? Used by the booking flow. */
function slotBookability(timings, date, time, booked, now) {
  if (!workingSlots(timings, date).includes(time)) return 'NOT_A_SLOT';
  if (isPast(date, time, now)) return 'PAST';
  if (booked.has(time)) return 'BOOKED';
  return 'AVAILABLE';
}

/** First free slot in the next `lookahead` days, or null. bookedByDate: Map(date -> Set(time)). */
function nextAvailable(timings, bookedByDate, now, lookahead = 14) {
  for (let i = 0; i <= lookahead; i += 1) {
    const date = addDays(now.date, i);
    const day = buildDay(timings, date, bookedByDate.get(date) || new Set(), now);
    const free = day.slots.find((s) => s.status === 'AVAILABLE');
    if (free) return { date, time: free.time };
  }
  return null;
}

/** Weekdays the doctor does not work, e.g. ['sun'] (shown greyed out in the calendar). */
function weeklyOffDays(timings) {
  const weekly = (timings && timings.weekly) || {};
  return ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].filter((d) => !weekly[d] || weekly[d].length === 0);
}

module.exports = { MAX_ADVANCE_DAYS, workingSlots, buildDay, slotBookability, nextAvailable, weeklyOffDays };
