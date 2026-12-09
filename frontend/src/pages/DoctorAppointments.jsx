import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { EmptyState, ErrorState, PageHeader, Pagination, Skeleton, StatusBadge, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatTime } from '../utils/format.js';

export default function DoctorAppointments() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') || 'upcoming';
  const page = Number(params.get('page') || 1);
  const q = params.get('q') || '';
  const [text, setText] = useState(q);
  const list = useApi(() => client.get('/appointments', { params: { view, page, q: q || undefined } }), [view, page, q]);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };

  return (
    <div>
      <PageHeader title="My appointments" subtitle="Everything booked with you, upcoming and past." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Appointment filter" className="flex gap-2">
          {[['upcoming', 'Upcoming'], ['past', 'Past']].map(([k, l]) => (
            <button key={k} role="tab" type="button" aria-selected={view === k} onClick={() => change({ view: k, page: '' })}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium ${view === k ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`}>{l}</button>
          ))}
        </div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
          <label htmlFor="da-search" className="sr-only">Search appointments</label>
          <input id="da-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search patient or reason"
            className="w-56 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
          <button type="submit" className={buttonSecondary}>Search</button>
        </form>
      </div>
      <div className="mt-5">
        {list.loading && <div role="status" aria-label="Loading" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && <EmptyState title="No appointments found" />}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <ul className="space-y-3">
              {list.data.data.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
                  <div>
                    <div className="flex items-center gap-2"><p className="font-semibold">{a.patient.name}</p><StatusBadge status={a.status} /></div>
                    <p className="text-sm"><span className="font-medium">{formatDate(a.date)}, {formatTime(a.time)}</span> · {a.reason}</p>
                  </div>
                  {a.prescriptionId && <Link to={`/doctor/prescriptions/${a.prescriptionId}`} className={buttonSecondary}>View prescription</Link>}
                  {!a.prescriptionId && a.status === 'COMPLETED' && <Link to={`/doctor/appointments/${a.id}/prescription`} className={buttonSecondary}>Write prescription</Link>}
                </li>
              ))}
            </ul>
            <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
          </>
        )}
      </div>
    </div>
  );
}
