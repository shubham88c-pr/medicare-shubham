'use strict';
const slots = require('../src/services/slotService');
const { addDays, weekdayKey, isValidDate } = require('../src/utils/dates');

// 2026-12-07 is a Monday
const timings = {
  slotMinutes: 30,
  weekly: { mon: [['10:00', '11:30'], ['14:00', '15:00']], tue: [], sun: [] },
};

describe('date helpers', () => {
  test('weekdayKey and addDays work on plain date strings', () => {
    expect(weekdayKey('2026-12-07')).toBe('mon');
    expect(weekdayKey('2026-12-13')).toBe('sun');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  test('isValidDate rejects impossible dates', () => {
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-2-3')).toBe(false);
    expect(isValidDate('2026-12-07')).toBe(true);
  });
});

describe('workingSlots', () => {
  test('splits each range into slots and keeps the last slot inside the range', () => {
    expect(slots.workingSlots(timings, '2026-12-07')).toEqual(['10:00', '10:30', '11:00', '14:00', '14:30']);
  });
  test('weekly off (empty or missing weekday) gives no slots', () => {
    expect(slots.workingSlots(timings, '2026-12-08')).toEqual([]); // tue: []
    expect(slots.workingSlots(timings, '2026-12-09')).toEqual([]); // wed: missing
  });
});

describe('buildDay', () => {
  const now = { date: '2026-12-07', time: '10:30' };
  test('marks past, booked and available slots', () => {
    const day = slots.buildDay(timings, '2026-12-07', new Set(['11:00']), now);
    expect(day.slots).toEqual([
      { time: '10:00', status: 'PAST' },
      { time: '10:30', status: 'PAST' }, // starting right now counts as past
      { time: '11:00', status: 'BOOKED' },
      { time: '14:00', status: 'AVAILABLE' },
      { time: '14:30', status: 'AVAILABLE' },
    ]);
  });
  test('a future date has no past slots; a past date is all PAST', () => {
    expect(slots.buildDay(timings, '2026-12-14', new Set(), now).slots.every((s) => s.status === 'AVAILABLE')).toBe(true);
    expect(slots.buildDay(timings, '2026-11-30', new Set(), now).slots.every((s) => s.status === 'PAST')).toBe(true);
  });
  test('a day off is flagged', () => {
    expect(slots.buildDay(timings, '2026-12-08', new Set(), now)).toEqual({ date: '2026-12-08', dayOff: true, slots: [] });
  });
});

describe('slotBookability', () => {
  const now = { date: '2026-12-07', time: '09:00' };
  const booked = new Set(['10:30']);
  test.each([
    ['10:00', 'AVAILABLE'],
    ['10:30', 'BOOKED'],
    ['10:15', 'NOT_A_SLOT'], // not on the 30-minute grid
    ['12:00', 'NOT_A_SLOT'], // lunch break
  ])('%s -> %s', (time, expected) => {
    expect(slots.slotBookability(timings, '2026-12-07', time, booked, now)).toBe(expected);
  });
  test('earlier today is PAST', () => {
    expect(slots.slotBookability(timings, '2026-12-07', '10:00', new Set(), { date: '2026-12-07', time: '10:45' })).toBe('PAST');
  });
});

describe('nextAvailable', () => {
  const now = { date: '2026-12-07', time: '15:00' };
  test('skips a day with nothing left and days off', () => {
    // today (mon) has nothing left after 15:00, tue/wed are off, so the next Monday is it
    expect(slots.nextAvailable(timings, new Map(), now, 14)).toEqual({ date: '2026-12-14', time: '10:00' });
  });
  test('returns null when nothing is free inside the window', () => {
    expect(slots.nextAvailable({ slotMinutes: 30, weekly: {} }, new Map(), now, 14)).toBeNull();
  });
});

describe('weeklyOffDays', () => {
  test('lists weekdays without hours', () => {
    expect(slots.weeklyOffDays(timings)).toEqual(['wed', 'thu', 'fri', 'sat', 'sun', 'tue'].sort((a, b) =>
      ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(a) - ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(b)));
  });
});
