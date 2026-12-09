import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorState, PageHeader, Pagination, Skeleton, StatusBadge, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney, formatTime } from '../utils/format.js';

export default function AdminAppointments() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const f = { view: params.get('view') || 'all', status: params.get('status') || '', doctorId: params.get('doctorId') || '', date: params.get('date') || '', q: params.get('q') || '' };
  const page = Number(params.get('page') || 1);
  const [text, setText] = useState(f.q);
  const [toCancel, setToCancel] = useState(null);
  const [busy, setBusy] = useState(false);

  const doctors = useApi(() => client.get('/doctors', { params: { limit: 50 } }), []);
  const list = useApi(() => client.get('/appointments', { params: { view: f.view, status: f.status || undefined, doctorId: f.doctorId || undefined, date: f.date || undefined, q: f.q || undefined, page } }), [f.view, f.status, f.doctorId, f.date, f.q, page]);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };
  const run = async (request, ok) => {
    setBusy(true);
    try { await request(); toast.success(ok); } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); setToCancel(null); list.reload(); }
  };
  const sel = 'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';

  return (
    <div>
      <PageHeader title="Appointments" subtitle="Every appointment in the hospital."
        action={<Link to="/admin/appointments/new" className={buttonPrimary}>Book for a patient</Link>} />
      <div className="flex flex-wrap items-end gap-3">
        <div><label htmlFor="aa-view" className="mb-1 block text-xs text-ink-soft">When</label>
          <select id="aa-view" className={sel} value={f.view} onChange={(e) => change({ view: e.target.value, page: '' })}><option value="all">All</option><option value="upcoming">Upcoming</option><option value="past">Past</option></select></div>
        <div><label htmlFor="aa-status" className="mb-1 block text-xs text-ink-soft">Status</label>
          <select id="aa-status" className={sel} value={f.status} onChange={(e) => change({ status: e.target.value, page: '' })}><option value="">Any</option><option value="CONFIRMED">Confirmed</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option><option value="NO_SHOW">No-show</option></select></div>
        <div><label htmlFor="aa-doc" className="mb-1 block text-xs text-ink-soft">Doctor</label>
          <select id="aa-doc" className={sel} value={f.doctorId} onChange={(e) => change({ doctorId: e.target.value, page: '' })}><option value="">All doctors</option>{(doctors.data?.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
        <div><label htmlFor="aa-date" className="mb-1 block text-xs text-ink-soft">Date</label>
          <input id="aa-date" type="date" className={sel} value={f.date} onChange={(e) => change({ date: e.target.value, page: '' })} /></div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
          <div><label htmlFor="aa-q" className="mb-1 block text-xs text-ink-soft">Search</label>
            <input id="aa-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Patient, doctor or reason" className={`${sel} w-52`} /></div>
          <button type="submit" className={`${buttonSecondary} self-end`}>Search</button>
        </form>
      </div>

      <div className="mt-5">
        {list.loading && <div role="status" aria-label="Loading" className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && <EmptyState title="No appointments match" />}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <ul className="space-y-3">
              {list.data.data.map((a) => (
                <li key={a.id} className="rounded-lg border border-slate-200 bg-white p-4 md:flex md:items-center md:justify-between md:gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{a.patient.name}</p><span className="text-ink-soft">with</span><p className="font-semibold">{a.doctor.name}</p><StatusBadge status={a.status} /></div>
                    <p className="text-sm"><span className="font-medium">{formatDate(a.date)}, {formatTime(a.time)}</span> · #{a.id} · {formatMoney(a.fee)}</p>
                    <p className="text-sm text-ink-soft">{a.reason}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 md:mt-0 md:justify-end">
                    {a.status === 'CONFIRMED' && <>
                      <button type="button" disabled={busy} onClick={() => run(() => client.patch(`/appointments/${a.id}/status`, { status: 'COMPLETED' }), 'Marked as completed')} className={buttonSecondary}>Complete</button>
                      <button type="button" disabled={busy} onClick={() => run(() => client.patch(`/appointments/${a.id}/status`, { status: 'NO_SHOW' }), 'Marked as no-show')} className={buttonSecondary}>No-show</button>
                    </>}
                    {a.canReschedule && <Link to={`/admin/appointments/${a.id}/reschedule`} className={buttonSecondary}>Reschedule</Link>}
                    {a.canCancel && <button type="button" onClick={() => setToCancel(a)} className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50">Cancel</button>}
                    {a.prescriptionId && <Link to={`/admin/prescriptions/${a.prescriptionId}`} className={buttonSecondary}>Prescription</Link>}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
          </>
        )}
      </div>
      {toCancel && <ConfirmDialog title="Cancel this appointment?" message={`${toCancel.patient.name} with ${toCancel.doctor.name} on ${formatDate(toCancel.date)} at ${formatTime(toCancel.time)}.`}
        confirmLabel="Yes, cancel it" busy={busy} onConfirm={() => run(() => client.patch(`/appointments/${toCancel.id}/cancel`), 'Appointment cancelled')} onCancel={() => setToCancel(null)} />}
    </div>
  );
}
