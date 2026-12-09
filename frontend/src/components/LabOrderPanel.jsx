import { useState } from 'react';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useToast } from './Toast.jsx';
import { buttonSecondary } from './ui.jsx';
import { addDaysTo, formatDate, formatMoney, todayString } from '../utils/format.js';

// Lets a doctor order a lab test for the patient of this visit, right from the prescription screen.
export default function LabOrderPanel({ appointmentId }) {
  const toast = useToast();
  const tests = useApi(() => client.get('/lab-tests', { params: { limit: 50 } }), []);
  const [testId, setTestId] = useState('');
  const [date, setDate] = useState(todayString());
  const [ordered, setOrdered] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const order = async () => {
    if (!testId) { setError('Choose a test'); return; }
    setBusy(true); setError('');
    try {
      const res = await client.post('/lab-bookings', { labTestId: Number(testId), bookingDate: date, appointmentId });
      setOrdered((o) => [...o, res.data.booking]);
      toast.success(`${res.data.booking.test.name} ordered`);
      setTestId('');
    } catch (err) { setError(fieldErrors(err).bookingDate || errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5" aria-labelledby="lab-order-h">
      <h2 id="lab-order-h" className="font-semibold">Order a lab test (optional)</h2>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="lo-test" className="mb-1 block text-sm font-medium">Test</label>
          <select id="lo-test" value={testId} onChange={(e) => { setTestId(e.target.value); setError(''); }} className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5">
            <option value="">Choose a test</option>
            {(tests.data?.data || []).map((t) => <option key={t.id} value={t.id}>{t.name} · {formatMoney(t.price)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="lo-date" className="mb-1 block text-sm font-medium">Sample date</label>
          <input id="lo-date" type="date" min={todayString()} max={addDaysTo(todayString(), 60)} value={date} onChange={(e) => setDate(e.target.value)} className="block rounded-md border border-slate-300 px-3 py-2" />
        </div>
        <button type="button" onClick={order} disabled={busy} className={buttonSecondary}>{busy ? 'Ordering…' : 'Order test'}</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {ordered.length > 0 && (
        <ul className="mt-3 text-sm" aria-label="Tests ordered in this session">
          {ordered.map((b) => <li key={b.id}>✓ {b.test.name} for {formatDate(b.bookingDate)} (booking #{b.id})</li>)}
        </ul>
      )}
    </section>
  );
}
