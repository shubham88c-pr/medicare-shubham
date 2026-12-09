import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState, ErrorState, PageHeader, Pagination, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate } from '../utils/format.js';

export default function PrescriptionList() {
  const { user } = useAuth();
  const isDoctor = user.role === 'DOCTOR';
  const isPatient = user.role === 'PATIENT';
  const base = { DOCTOR: '/doctor', PATIENT: '/patient', ADMIN: '/admin' }[user.role];
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const q = params.get('q') || '';
  const [text, setText] = useState(q);
  const list = useApi(() => client.get('/prescriptions', { params: { page, q: q || undefined } }), [page, q]);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };

  return (
    <div>
      <PageHeader title="Prescriptions" subtitle={isDoctor ? 'Prescriptions you have written.' : isPatient ? 'Your prescription history.' : 'All prescriptions (read only).'} />
      <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
        <label htmlFor="rx-search" className="sr-only">Search prescriptions</label>
        <input id="rx-search" type="search" value={text} onChange={(e) => setText(e.target.value)}
          placeholder={isPatient ? 'Search doctor, reason or medicine' : 'Search patient, doctor or medicine'}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5 sm:max-w-md" />
        <button type="submit" className={buttonSecondary}>Search</button>
      </form>

      <div className="mt-5">
        {list.loading && <div role="status" aria-label="Loading prescriptions" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && (
          <EmptyState title={q ? 'No matching prescriptions' : 'No prescriptions yet'}
            message={!q && isPatient ? 'After a doctor completes your visit, the prescription appears here.' : undefined}
            action={!q && isPatient && <Link to="/patient/doctors" className={buttonPrimary}>Find a doctor</Link>} />
        )}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <ul className="space-y-3">
              {list.data.data.map((r) => (
                <li key={r.id}>
                  <Link to={`${base}/prescriptions/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 hover:border-brand">
                    <div>
                      <p className="font-semibold">#RX-{r.id} · {isPatient ? r.doctor.name : isDoctor ? r.patient.name : `${r.patient.name} · ${r.doctor.name}`}</p>
                      <p className="text-sm text-ink-soft">{formatDate(r.visitDate)} · {r.reason}</p>
                    </div>
                    <p className="text-sm font-medium">{r.itemCount} medicine{r.itemCount === 1 ? '' : 's'} <span aria-hidden="true">›</span></p>
                  </Link>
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
