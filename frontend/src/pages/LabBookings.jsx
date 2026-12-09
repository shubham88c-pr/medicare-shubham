import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Badge, CardSkeletons, EmptyState, ErrorState, PageHeader, Pagination, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { downloadFile } from '../utils/download.js';
import { addDaysTo, formatDate, formatMoney, todayString } from '../utils/format.js';

const STEPS = [['BOOKED', 'Booked'], ['SAMPLE_COLLECTED', 'Sample collected'], ['REPORT_READY', 'Report ready']];
const NEXT = { BOOKED: ['SAMPLE_COLLECTED', 'Mark sample collected'], SAMPLE_COLLECTED: ['REPORT_READY', 'Mark report ready'] };

/** One screen per role: patients browse + book + track, doctors see what they ordered, admins move bookings along. */
export default function LabBookings() {
  const { user } = useAuth();
  const isPatient = user.role === 'PATIENT';
  return (
    <div>
      <PageHeader title={isPatient ? 'Lab tests' : user.role === 'ADMIN' ? 'Lab bookings' : 'Tests I ordered'}
        subtitle={isPatient ? 'Book a test and track it until the report is ready.' : user.role === 'ADMIN' ? 'Update the status as samples are collected and reports are ready.' : 'Lab tests you ordered for your patients.'} />
      {isPatient && <TestCatalogue />}
      <Bookings role={user.role} />
    </div>
  );
}

function TestCatalogue() {
  const toast = useToast();
  const tests = useApi(() => client.get('/lab-tests', { params: { limit: 50 } }), []);
  const [open, setOpen] = useState(null);
  const [date, setDate] = useState(addDaysTo(todayString(), 1));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const book = async () => {
    setBusy(true); setError('');
    try {
      await client.post('/lab-bookings', { labTestId: open.id, bookingDate: date });
      toast.success(`${open.name} booked for ${formatDate(date)}`);
      setOpen(null);
      window.dispatchEvent(new Event('lab:changed'));
    } catch (err) { setError(fieldErrors(err).bookingDate || errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <section aria-labelledby="tests-h" className="mb-8">
      <h2 id="tests-h" className="mb-3 font-semibold">Available tests</h2>
      {tests.loading && <CardSkeletons count={3} />}
      {tests.error && <ErrorState message={tests.error} onRetry={tests.reload} />}
      {tests.data && tests.data.data.length === 0 && <EmptyState title="No tests available" />}
      {tests.data && tests.data.data.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tests.data.data.map((t) => (
            <li key={t.id} className="flex flex-col rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{t.name}</h3><p className="font-semibold">{formatMoney(t.price)}</p></div>
              <p className="mt-1 text-sm text-ink-soft">{t.description}</p>
              <p className="mt-2 text-sm">Report in about <strong>{t.turnaroundHours} hours</strong></p>
              {open?.id === t.id ? (
                <div className="mt-3">
                  <label htmlFor={`d-${t.id}`} className="block text-sm font-medium">Sample date</label>
                  <input id={`d-${t.id}`} type="date" min={todayString()} max={addDaysTo(todayString(), 60)} value={date} onChange={(e) => { setDate(e.target.value); setError(''); }} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" />
                  {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
                  <div className="mt-3 flex gap-2"><button type="button" onClick={book} disabled={busy} className={`${buttonPrimary} flex-1`}>{busy ? 'Booking…' : 'Confirm booking'}</button><button type="button" onClick={() => setOpen(null)} className={buttonSecondary}>Cancel</button></div>
                </div>
              ) : (
                <button type="button" onClick={() => { setOpen(t); setError(''); }} className={`${buttonPrimary} mt-auto`}>Book test</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Bookings({ role }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const page = Number(params.get('page') || 1);
  const [text, setText] = useState(q);
  const [busyId, setBusyId] = useState(null);
  const [tick, setTick] = useState(0);
  const list = useApi(() => client.get('/lab-bookings', { params: { status: status || undefined, q: q || undefined, page } }), [status, q, page, tick]);

  // the catalogue above tells us when a new booking was made
  useEffect(() => {
    const onChanged = () => setTick((t) => t + 1);
    window.addEventListener('lab:changed', onChanged);
    return () => window.removeEventListener('lab:changed', onChanged);
  }, []);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };
  const advance = async (b, next) => {
    setBusyId(b.id);
    try { await client.patch(`/lab-bookings/${b.id}/status`, { status: next }); toast.success(`${b.test.name} updated`); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusyId(null); list.reload(); }
  };
  const download = async (b) => {
    try { await downloadFile(`/lab-bookings/${b.id}/report`, `lab-report-${b.id}.pdf`); }
    catch (err) { toast.error(err.response?.data instanceof Blob ? 'The report could not be downloaded' : errorMessage(err)); }
  };

  return (
    <section aria-labelledby="bookings-h">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="bookings-h" className="font-semibold">{role === 'PATIENT' ? 'My bookings' : 'Bookings'}</h2>
        <div className="flex flex-wrap gap-2">
          <label htmlFor="lb-status" className="sr-only">Status</label>
          <select id="lb-status" value={status} onChange={(e) => change({ status: e.target.value, page: '' })} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">All statuses</option>{STEPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
            <label htmlFor="lb-q" className="sr-only">Search bookings</label>
            <input id="lb-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={role === 'PATIENT' ? 'Search tests' : 'Search test or patient'} className="w-48 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
            <button type="submit" className={buttonSecondary}>Search</button>
          </form>
        </div>
      </div>
      {list.loading && <div role="status" aria-label="Loading bookings" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      {!list.loading && !list.error && list.data.data.length === 0 && <EmptyState title="No lab bookings" message={role === 'PATIENT' ? 'Book a test above and it will show up here.' : undefined} />}
      {!list.loading && !list.error && list.data.data.length > 0 && (
        <>
          <ul className="space-y-3">
            {list.data.data.map((b) => {
              const idx = STEPS.findIndex(([s]) => s === b.status);
              return (
                <li key={b.id} className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{b.test.name} <span className="font-normal text-ink-soft">· #{b.id}</span></p>
                      <p className="text-sm text-ink-soft">
                        {role !== 'PATIENT' && <>{b.patient.name} · </>}Sample date {formatDate(b.bookingDate)} · {formatMoney(b.test.price)}
                        {b.orderedBy && <> · Ordered by {b.orderedBy.name}</>}
                      </p>
                      {!b.reportReady && <p className="text-sm text-ink-soft">Expected report: {formatDate(b.expectedReportDate)}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {b.reportReady && <button type="button" onClick={() => download(b)} className={buttonPrimary}>Download report</button>}
                      {role === 'ADMIN' && NEXT[b.status] && <button type="button" disabled={busyId === b.id} onClick={() => advance(b, NEXT[b.status][0])} className={buttonSecondary}>{NEXT[b.status][1]}</button>}
                    </div>
                  </div>
                  <ol aria-label="Progress" className="mt-3 flex flex-wrap gap-2 text-xs">
                    {STEPS.map(([s, label], i) => (
                      <li key={s}><Badge tone={i < idx ? 'green' : i === idx ? (s === 'REPORT_READY' ? 'green' : 'amber') : 'slate'}>{i <= idx ? '✓ ' : ''}{label}</Badge></li>
                    ))}
                  </ol>
                </li>
              );
            })}
          </ul>
          <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
        </>
      )}
    </section>
  );
}
