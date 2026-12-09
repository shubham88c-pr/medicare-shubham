import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import Calendar from '../components/Calendar.jsx';
import { useToast } from '../components/Toast.jsx';
import { Avatar, ErrorState, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney, formatTime, todayString } from '../utils/format.js';

/**
 * Booking (and rescheduling, when `rescheduleId` is in the URL).
 * Steps: pick a date -> pick a live slot -> say why -> confirm.
 * Every list on this screen comes from the API; the server also re-checks everything on submit.
 */
export default function BookAppointment({ mode = 'book' }) {
  const params = useParams();
  const { user } = useAuth();
  const [search] = useSearchParams();
  const isAdmin = user.role === 'ADMIN';
  const base = isAdmin ? '/admin' : '/patient';
  const forPatientId = isAdmin ? Number(search.get('patientId')) || null : null;
  const navigate = useNavigate();
  const toast = useToast();
  const rescheduling = mode === 'reschedule';

  // When rescheduling we start from the appointment, which tells us the doctor.
  const appt = useApi(() => (rescheduling ? client.get(`/appointments/${params.id}`) : Promise.resolve({ data: null })), [params.id, mode]);
  const doctorId = rescheduling ? appt.data?.appointment.doctor.id : params.id;

  if (rescheduling && appt.loading) return <PageLoading />;
  if (rescheduling && appt.error) return <ErrorState message={appt.error} onRetry={appt.reload} />;
  if (rescheduling && !appt.data.appointment.canReschedule) {
    return (
      <div>
        <ErrorState message="This appointment can no longer be rescheduled." />
        <Link to={`${base}/appointments`} className="mt-4 inline-block font-medium text-brand underline">Back to appointments</Link>
      </div>
    );
  }
  return (
    <Flow key={doctorId} doctorId={doctorId} existing={rescheduling ? appt.data.appointment : null}
      navigate={navigate} toast={toast} base={base} forPatientId={forPatientId} isAdmin={isAdmin} />
  );
}

const PageLoading = () => (
  <div role="status" aria-label="Loading" className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-80" /></div>
);

function Flow({ doctorId, existing, toast, base, forPatientId, isAdmin }) {
  const today = todayString();
  const doctor = useApi(() => client.get(`/doctors/${doctorId}`), [doctorId]);
  const calendar = useApi(() => client.get(`/doctors/${doctorId}/availability`, { params: { days: 60 } }), [doctorId]);

  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [reason, setReason] = useState(existing ? existing.reason : '');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(null);

  const slots = useApi(
    () => (date ? client.get(`/doctors/${doctorId}/slots`, { params: { date } }) : Promise.resolve({ data: null })),
    [doctorId, date]);

  if (doctor.loading || calendar.loading) return <PageLoading />;
  if (doctor.error) {
    return (
      <div>
        <ErrorState message={doctor.error} onRetry={doctor.reload} />
        <Link to={isAdmin ? '/admin/appointments' : '/patient/doctors'} className="mt-4 inline-block font-medium text-brand underline">Back</Link>
      </div>
    );
  }
  if (calendar.error) return <ErrorState message={calendar.error} onRetry={calendar.reload} />;

  const doc = doctor.data;
  const dayMap = new Map(calendar.data.days.map((d) => [d.date, d]));
  const lastDay = calendar.data.days[calendar.data.days.length - 1]?.date;

  if (isAdmin && !existing && !forPatientId) return <ErrorState message="Choose a patient first." />;
  if (done) return <Confirmation appointment={done} rescheduled={Boolean(existing)} base={base} />;

  const submit = async () => {
    const found = {};
    if (!date) found.date = 'Pick a date';
    else if (!time) found.time = 'Pick a time slot';
    if (!existing && reason.trim().length < 3) found.reason = 'Tell the doctor the reason in a few words';
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    setFormError('');
    try {
      const res = existing
        ? await client.patch(`/appointments/${existing.id}/reschedule`, { date, time })
        : await client.post('/appointments', { doctorId: doc.id, date, time, reason: reason.trim(), patientId: forPatientId || undefined });
      toast.success(existing ? 'Appointment rescheduled' : 'Appointment confirmed');
      setDone(res.data.appointment);
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
      if (err.response?.status === 409) {
        // Someone took the slot first (or it clashes with another booking): refresh what is free.
        setTime('');
        slots.reload();
        calendar.reload();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Link to={isAdmin ? '/admin/appointments' : `/patient/doctors/${doc.id}`} className="text-sm font-medium text-brand underline">{isAdmin ? '← Appointments' : '← Back to profile'}</Link>
      <header className="mt-4 flex items-center gap-4">
        <Avatar name={doc.name} />
        <div>
          <h1 className="text-2xl font-semibold">{existing ? 'Reschedule appointment' : 'Book appointment'}</h1>
          <p className="text-ink-soft">{doc.name} · {doc.specialization} · {formatMoney(doc.consultationFee)}</p>
        </div>
      </header>

      {existing && (
        <p className="mt-4 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm">
          Current appointment: <strong>{formatDate(existing.date)} at {formatTime(existing.time)}</strong>. Pick a new date and time below.
        </p>
      )}

      {formError && <div role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</div>}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="step-date" className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 id="step-date" className="font-semibold">1. Select a date</h2>
          <div className="mt-4">
            <Calendar days={dayMap} value={date} today={today} lastDay={lastDay}
              onChange={(d) => { setDate(d); setTime(''); setErrors((e) => ({ ...e, date: '' })); setFormError(''); }} />
          </div>
          {errors.date && <p role="alert" className="mt-2 text-sm text-red-700">{errors.date}</p>}
        </section>

        <section aria-labelledby="step-slot" className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 id="step-slot" className="font-semibold">2. Select a time{date ? ` · ${formatDate(date)}` : ''}</h2>
          <div className="mt-4">
            {!date && <p className="text-ink-soft">Pick a date to see the live slots.</p>}
            {date && slots.loading && <div role="status" aria-label="Loading slots" className="grid grid-cols-2 gap-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11" />)}</div>}
            {date && slots.error && <ErrorState message={slots.error} onRetry={slots.reload} />}
            {date && slots.data && slots.data.slots.length === 0 && <p className="text-ink-soft">The doctor does not see patients on this day.</p>}
            {date && slots.data && slots.data.slots.length > 0 && (
              <div role="group" aria-label="Available time slots" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {slots.data.slots.map((s) => {
                  const taken = s.status !== 'AVAILABLE';
                  const selected = time === s.time;
                  return (
                    <button key={s.time} type="button" disabled={taken} aria-pressed={selected}
                      onClick={() => { setTime(s.time); setErrors((e) => ({ ...e, time: '' })); setFormError(''); }}
                      className={`rounded-md border px-3 py-2.5 text-sm font-medium disabled:cursor-not-allowed ${
                        selected ? 'border-brand bg-brand text-white'
                          : taken ? 'border-slate-200 bg-slate-50 text-slate-400'
                            : 'border-brand text-brand hover:bg-brand-wash'}`}>
                      {formatTime(s.time)}
                      {s.status === 'BOOKED' && <span className="block text-xs font-normal">Booked</span>}
                      {s.status === 'PAST' && <span className="block text-xs font-normal">Passed</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {errors.time && <p role="alert" className="mt-2 text-sm text-red-700">{errors.time}</p>}
          </div>

          {!existing && (
            <div className="mt-6">
              <label htmlFor="reason" className="mb-1 block font-semibold">3. Reason for visit</label>
              <textarea id="reason" rows={3} maxLength={500} value={reason} placeholder="e.g. Chest pain since 2 days"
                aria-invalid={errors.reason ? 'true' : undefined} aria-describedby={errors.reason ? 'reason-err' : undefined}
                onChange={(e) => { setReason(e.target.value); setErrors((er) => ({ ...er, reason: '' })); }}
                className={`block w-full rounded-md border bg-white px-3 py-2 ${errors.reason ? 'border-red-500' : 'border-slate-300'}`} />
              {errors.reason && <p id="reason-err" role="alert" className="mt-1 text-sm text-red-700">{errors.reason}</p>}
            </div>
          )}
        </section>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-slate-900 px-5 py-4 text-white">
        <p className="text-sm">
          <span className="font-semibold">Summary: </span>
          {doc.name} · {date && time ? `${formatDate(date)}, ${formatTime(time)}` : 'choose a date and time'} · {formatMoney(doc.consultationFee)}
        </p>
        <button type="button" onClick={submit} disabled={submitting}
          className="rounded-md bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-teal-400 disabled:opacity-60">
          {submitting ? 'Please wait…' : existing ? 'Confirm new time' : 'Confirm booking'}
        </button>
      </div>
    </div>
  );
}

function Confirmation({ appointment: a, rescheduled, base }) {
  return (
    <div className="mx-auto max-w-lg rounded-lg border border-emerald-200 bg-white p-8 text-center">
      <p aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</p>
      <h1 className="mt-4 text-2xl font-semibold">{rescheduled ? 'Appointment rescheduled' : 'Appointment confirmed'}</h1>
      <p className="mt-1 text-ink-soft">Appointment ID <strong className="text-ink">#{a.id}</strong></p>
      <dl className="mx-auto mt-5 grid max-w-xs grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-left">
        <dt className="text-ink-soft">Patient</dt><dd className="font-medium">{a.patient.name}</dd>
        <dt className="text-ink-soft">Doctor</dt><dd className="font-medium">{a.doctor.name}</dd>
        <dt className="text-ink-soft">Date</dt><dd className="font-medium">{formatDate(a.date)}</dd>
        <dt className="text-ink-soft">Time</dt><dd className="font-medium">{formatTime(a.time)}</dd>
        <dt className="text-ink-soft">Fee</dt><dd className="font-medium">{formatMoney(a.fee)}</dd>
      </dl>
      <div className="mt-6 flex justify-center gap-3">
        <Link to={`${base}/appointments`} className={buttonPrimary}>{base === '/admin' ? 'All appointments' : 'My appointments'}</Link>
        <Link to={base} className={buttonSecondary}>{base === '/admin' ? 'Overview' : 'Dashboard'}</Link>
      </div>
    </div>
  );
}
