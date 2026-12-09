import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../components/Toast.jsx';
import { Avatar, EmptyState, ErrorState, PageHeader, Skeleton, StatusBadge, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { addDaysTo, formatDate, formatTime, todayString } from '../utils/format.js';

export default function DoctorQueue() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = todayString();
  const date = params.get('date') || today;
  const { data, loading, error, reload } = useApi(() => client.get('/appointments/queue', { params: { date } }), [date]);
  const stats = useApi(() => client.get('/appointments/stats'), [data?.summary?.completed, data?.summary?.confirmed]);
  const [noShow, setNoShow] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const setDate = (d) => setParams(d === today ? {} : { date: d });

  const mark = async (appt, status) => {
    setBusyId(appt.id);
    try {
      await client.patch(`/appointments/${appt.id}/status`, { status });
      toast.success(status === 'COMPLETED' ? `${appt.patient.name} marked as completed` : `${appt.patient.name} marked as no-show`);
      setNoShow(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
      setNoShow(null);
      reload();
    } finally {
      setBusyId(null);
    }
  };

  const isToday = date === today;
  const s = data?.summary;
  return (
    <div>
      <PageHeader
        title={isToday ? "Today's patients" : `Patients on ${formatDate(date)}`}
        subtitle={s ? `${s.total} appointment${s.total === 1 ? '' : 's'} · ${s.confirmed} pending` : ' '}
        action={
          <div className="flex items-center gap-2">
            <button type="button" className={buttonSecondary} onClick={() => setDate(addDaysTo(date, -1))} aria-label="Previous day">‹</button>
            <label htmlFor="queue-date" className="sr-only">Queue date</label>
            <input id="queue-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
            <button type="button" className={buttonSecondary} onClick={() => setDate(addDaysTo(date, 1))} aria-label="Next day">›</button>
            {!isToday && <button type="button" className={buttonSecondary} onClick={() => setDate(today)}>Today</button>}
          </div>
        } />

      {stats.data && (
        <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[['Patients seen (all time)', stats.data.patientsSeen], ['Booked, next 7 days', stats.data.nextSevenDays], ['Rating', `${stats.data.rating.toFixed(1)} ★`], ['Reviews', stats.data.reviewCount]].map(([l, v]) => (
            <div key={l} className="rounded-lg border border-slate-200 bg-white px-4 py-3"><dt className="text-sm text-ink-soft">{l}</dt><dd className="text-xl font-semibold">{v}</dd></div>
          ))}
        </dl>
      )}

      {loading && <div role="status" aria-label="Loading queue" className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      {!loading && error && <ErrorState message={error} onRetry={reload} />}
      {!loading && !error && data.data.length === 0 && (
        <EmptyState title="No appointments" message={isToday ? 'Nobody is booked for today.' : 'Nobody is booked on this day.'} />
      )}
      {!loading && !error && data.data.length > 0 && (
        <>
          <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Pending', s.confirmed], ['Completed', s.completed], ['No-show', s.noShow], ['Cancelled', s.cancelled]].map(([l, v]) => (
              <div key={l} className="rounded-lg border border-slate-200 bg-white px-4 py-3"><dt className="text-sm text-ink-soft">{l}</dt><dd className="text-xl font-semibold">{v}</dd></div>
            ))}
          </dl>
          <ul className="space-y-3">
            {data.data.map((a) => (
              <li key={a.id} className="rounded-lg border border-slate-200 bg-white p-4 md:flex md:items-center md:justify-between md:gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <Avatar name={a.patient.name} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{a.patient.name}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="text-sm"><span className="font-medium">{formatTime(a.time)}</span> · {a.reason}</p>
                    <p className="text-sm text-ink-soft">
                      {[a.patient.age && `${a.patient.age} yrs`, a.patient.gender && a.patient.gender.toLowerCase(), a.patient.bloodGroup].filter(Boolean).join(' · ') || 'No health details on file'}
                      {a.patient.allergies && <span className="text-amber-800"> · Allergies: {a.patient.allergies}</span>}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 md:mt-0 md:justify-end">
                  {a.status === 'CONFIRMED' && (
                    <>
                      <button type="button" disabled={busyId === a.id} onClick={() => mark(a, 'COMPLETED')} className={buttonPrimary}>Complete</button>
                      <button type="button" disabled={busyId === a.id} onClick={() => setNoShow(a)} className={buttonSecondary}>No-show</button>
                    </>
                  )}
                  {a.status === 'COMPLETED' && !a.prescriptionId && (
                    <Link to={`/doctor/appointments/${a.id}/prescription`} className={buttonPrimary}>Write prescription</Link>
                  )}
                  {a.prescriptionId && <Link to={`/doctor/prescriptions/${a.prescriptionId}`} className={buttonSecondary}>View prescription</Link>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {noShow && (
        <ConfirmDialog title="Mark as no-show?" message={`${noShow.patient.name} (${formatTime(noShow.time)}) will be recorded as not having attended. This cannot be undone.`}
          confirmLabel="Mark no-show" cancelLabel="Go back" busy={busyId === noShow.id}
          onConfirm={() => mark(noShow, 'NO_SHOW')} onCancel={() => setNoShow(null)} />
      )}
    </div>
  );
}
