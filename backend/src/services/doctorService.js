'use strict';
const AppError = require('../utils/AppError');
const repo = require('../repositories/doctorRepository');
const { nowInClinic, addDays, trimSeconds } = require('../utils/dates');
const slots = require('./slotService');

const DEFAULT_LIMIT = 10;
const LOOKAHEAD_DAYS = 14; // how far we search for a doctor's "next available slot"

/** rows -> Map(doctorId -> Map(date -> Set('HH:MM'))) so lookups while building slots are cheap. */
function indexBooked(rows) {
  const byDoctor = new Map();
  for (const r of rows) {
    if (!byDoctor.has(r.doctor_id)) byDoctor.set(r.doctor_id, new Map());
    const byDate = byDoctor.get(r.doctor_id);
    if (!byDate.has(r.appointment_date)) byDate.set(r.appointment_date, new Set());
    byDate.get(r.appointment_date).add(trimSeconds(r.slot_time));
  }
  return byDoctor;
}

// What the API shows about a doctor. user_id, email and phone are deliberately not included.
const toDoctor = (row) => ({
  id: row.id,
  name: row.name,
  specialization: row.specialization,
  qualifications: row.qualifications,
  experienceYears: row.experience_years,
  consultationFee: row.consultation_fee,
  rating: Number(row.rating),
  reviewCount: row.review_count,
  bio: row.bio,
});

async function list(query) {
  const now = nowInClinic();
  const page = query.page || 1;
  const limit = query.limit || DEFAULT_LIMIT;
  const symptomSpecs = query.q ? await repo.specializationsForSymptom(query.q) : [];

  // The availability filter depends on live bookings, so it is applied in code.
  // That means we need every match first and paginate afterwards.
  const needsAvailability = Boolean(query.availability);
  const { rows, total } = await repo.search(query, symptomSpecs, {
    limit, offset: (page - 1) * limit, paginate: !needsAvailability,
  });

  const booked = indexBooked(
    await repo.bookedSlots(rows.map((r) => r.id), now.date, addDays(now.date, LOOKAHEAD_DAYS)));

  let cards = rows.map((row) => ({
    ...toDoctor(row),
    nextAvailable: slots.nextAvailable(row.timings, booked.get(row.id) || new Map(), now, LOOKAHEAD_DAYS),
    _timings: row.timings,
  }));

  let totalMatches = total;
  if (needsAvailability) {
    const target = query.availability === 'today' ? now.date : addDays(now.date, 1);
    cards = cards.filter((c) => {
      const day = slots.buildDay(c._timings, target, (booked.get(c.id) || new Map()).get(target) || new Set(), now);
      return day.slots.some((s) => s.status === 'AVAILABLE');
    });
    totalMatches = cards.length;
    cards = cards.slice((page - 1) * limit, page * limit);
  }

  return {
    data: cards.map(({ _timings, ...card }) => card),
    pagination: { page, limit, total: totalMatches, totalPages: Math.max(1, Math.ceil(totalMatches / limit)) },
  };
}

async function getProfile(id) {
  const row = await repo.findActiveById(id);
  if (!row) throw AppError.notFound('Doctor not found');
  const now = nowInClinic();
  const booked = indexBooked(await repo.bookedSlots([id], now.date, addDays(now.date, LOOKAHEAD_DAYS)));
  const reviews = await repo.recentReviews(id, 5);
  return {
    ...toDoctor(row),
    timings: row.timings,
    weeklyOffDays: slots.weeklyOffDays(row.timings),
    maxAdvanceDays: slots.MAX_ADVANCE_DAYS,
    nextAvailable: slots.nextAvailable(row.timings, booked.get(id) || new Map(), now, LOOKAHEAD_DAYS),
    reviews: reviews.map((r) => ({
      id: r.id, rating: r.rating, comment: r.comment, createdAt: r.created_at, patientName: r.patient_name,
    })),
  };
}

/** Live slots for one doctor on one date, each marked AVAILABLE / BOOKED / PAST. */
async function getSlots(id, date) {
  const row = await repo.findActiveById(id);
  if (!row) throw AppError.notFound('Doctor not found');
  const now = nowInClinic();
  if (date < now.date) throw AppError.badRequest('Invalid date: that day has already passed');
  if (date > addDays(now.date, slots.MAX_ADVANCE_DAYS)) {
    throw AppError.badRequest(`Invalid date: appointments open only ${slots.MAX_ADVANCE_DAYS} days ahead`);
  }
  const booked = indexBooked(await repo.bookedSlots([id], date, date));
  const day = slots.buildDay(row.timings, date, (booked.get(id) || new Map()).get(date) || new Set(), now);
  return { doctorId: id, consultationFee: row.consultation_fee, slotMinutes: row.timings.slotMinutes || 30, ...day };
}

/** Per-day summary for the booking calendar: is the doctor working, and how many slots are free. */
async function getAvailability(id, from, days) {
  const row = await repo.findActiveById(id);
  if (!row) throw AppError.notFound('Doctor not found');
  const now = nowInClinic();
  const start = from && from > now.date ? from : now.date;
  const count = Math.min(days || 30, slots.MAX_ADVANCE_DAYS);
  const end = addDays(start, count - 1);
  const booked = indexBooked(await repo.bookedSlots([id], start, end)).get(id) || new Map();

  const out = [];
  for (let i = 0; i < count; i += 1) {
    const date = addDays(start, i);
    if (date > addDays(now.date, slots.MAX_ADVANCE_DAYS)) break;
    const day = slots.buildDay(row.timings, date, booked.get(date) || new Set(), now);
    out.push({ date, working: !day.dayOff, freeSlots: day.slots.filter((s) => s.status === 'AVAILABLE').length });
  }
  return { doctorId: id, days: out };
}

const specializations = async () =>
  (await repo.listSpecializations()).map((r) => ({ name: r.specialization, doctors: r.doctors }));

module.exports = { list, getProfile, getSlots, getAvailability, specializations };
