import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import ReviewDialog from '../components/ReviewDialog.jsx';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorState, PageHeader, Pagination, Skeleton, StatusBadge, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney, formatTime } from '../utils/format.js';

const TABS = [['upcoming', 'Upcoming'], ['past', 'Past']];

export default function MyAppointments() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') || 'upcoming';
  const page = Number(params.get('page') || 1);
  const q = params.get('q') || '';
  const [text, setText] = useState(q);
  const [toCancel, setToCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [toReview, setToReview] = useState(null);

  const list = useApi(
    () => client.get('/appointments/mine', { params: { view, page, q: q || undefined } }),
    [view, page, q]);

  const change = (patch) => {
    const next = Object.fromEntries(params);
    Object.assign(next, patch);
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };

  const confirmCancel = async () => {
    setCancelling(true);
    try {
      await client.patch(`/appointments/${toCancel.id}/cancel`);
      toast.success('Appointment cancelled');
      setToCancel(null);
      list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
      setToCancel(null);
      list.reload();
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div>
      <PageHeader title="My appointments" subtitle="Your upcoming and past visits."
        action={<Link to="/patient/doctors" className={buttonPrimary}>Book appointment</Link>} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Appointment filter" className="flex gap-2">
          {TABS.map(([key, label]) => (
            <button key={key} role="tab" type="button" aria-selected={view === key}
              onClick={() => change({ view: key, page: '' })}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium ${view === key ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`}>
              {label}
            </button>
          ))}
        </div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
          <label htmlFor="appt-search" className="sr-only">Search appointments</label>
          <input id="appt-search" type="search" value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Search doctor or reason" className="w-56 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
          <button type="submit" className={buttonSecondary}>Search</button>
        </form>
      </div>

      <div className="mt-5">
        {list.loading && <div role="status" aria-label="Loading appointments" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && (
          <EmptyState title={q ? 'No matching appointments' : view === 'upcoming' ? 'No upcoming appointments' : 'No past appointments'}
            message={view === 'upcoming' && !q ? 'Find a doctor and book your first visit.' : undefined}
            action={view === 'upcoming' && !q && <Link to="/patient/doctors" className={buttonPrimary}>Find a doctor</Link>} />
        )}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <ul className="space-y-3">
              {list.data.data.map((a) => (
                <li key={a.id} className="rounded-lg border border-slate-200 bg-white p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{a.doctor.name}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="text-sm text-ink-soft">{a.doctor.specialization} · #{a.id}</p>
                    <p className="mt-1 text-sm"><span className="font-medium">{formatDate(a.date)}, {formatTime(a.time)}</span> · {formatMoney(a.fee)}</p>
                    <p className="text-sm text-ink-soft">Reason: {a.reason}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 sm:mt-0 sm:justify-end">
                    {a.canReview && <button type="button" onClick={() => setToReview(a)} className={buttonSecondary}>Rate visit</button>}
                    {a.review && <span className="self-center text-sm text-ink-soft">You rated {a.review}★</span>}
                    {a.prescriptionId && <Link to={`/patient/prescriptions/${a.prescriptionId}`} className={buttonSecondary}>View prescription</Link>}
                    {a.canReschedule && <Link to={`/patient/appointments/${a.id}/reschedule`} className={buttonSecondary}>Reschedule</Link>}
                    {a.canCancel && (
                      <button type="button" onClick={() => setToCancel(a)}
                        className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50">
                        Cancel
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
          </>
        )}
      </div>

      {toReview && <ReviewDialog appointment={toReview} onCancel={() => setToReview(null)} onDone={() => { toast.success('Thanks for your review'); setToReview(null); list.reload(); }} />}
      {toCancel && (
        <ConfirmDialog title="Cancel this appointment?"
          message={`${toCancel.doctor.name} on ${formatDate(toCancel.date)} at ${formatTime(toCancel.time)}. The slot will be released for other patients.`}
          confirmLabel="Yes, cancel it" busy={cancelling} onConfirm={confirmCancel} onCancel={() => setToCancel(null)} />
      )}
    </div>
  );
}
