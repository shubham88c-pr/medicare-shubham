import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import useDebounced from '../hooks/useDebounced.js';
import { PageHeader, buttonPrimary } from '../components/ui.jsx';

// Front-desk step before the normal booking screen: which patient, which doctor.
export default function AdminBookPicker() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const [patient, setPatient] = useState(null);
  const [doctorId, setDoctorId] = useState('');
  const [error, setError] = useState('');
  const patients = useApi(() => client.get('/admin/users', { params: { role: 'PATIENT', status: 'active', q: q || undefined, limit: 8 } }), [q]);
  const doctors = useApi(() => client.get('/doctors', { params: { limit: 50 } }), []);

  const next = () => {
    if (!patient) { setError('Choose a patient'); return; }
    if (!doctorId) { setError('Choose a doctor'); return; }
    navigate(`/admin/book/${doctorId}?patientId=${patient.patient.id}`);
  };

  return (
    <div className="max-w-2xl">
      <PageHeader title="Book for a patient" subtitle="Choose who the appointment is for, then pick a date and time." />
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <label htmlFor="bp-q" className="font-semibold">1. Patient</label>
        <input id="bp-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by name, email or phone" className="mt-2 block w-full rounded-md border border-slate-300 px-3 py-2.5" />
        <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200" aria-live="polite">
          {(patients.data?.data || []).map((u) => (
            <li key={u.id}><button type="button" onClick={() => { setPatient(u); setError(''); }} aria-pressed={patient?.id === u.id}
              className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 ${patient?.id === u.id ? 'bg-brand-wash' : ''}`}>
              <span className="font-medium">{u.name}</span><span className="text-ink-soft">{u.email}</span></button></li>
          ))}
          {patients.data && patients.data.data.length === 0 && <li className="px-3 py-2 text-sm text-ink-soft">No patients found.</li>}
        </ul>
        {patient && <p className="mt-2 text-sm">Selected: <strong>{patient.name}</strong></p>}

        <label htmlFor="bp-doc" className="mt-6 block font-semibold">2. Doctor</label>
        <select id="bp-doc" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setError(''); }} className="mt-2 block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5">
          <option value="">Choose a doctor</option>
          {(doctors.data?.data || []).map((d) => <option key={d.id} value={d.id}>{d.name} · {d.specialization}</option>)}
        </select>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <button type="button" onClick={next} className={`${buttonPrimary} mt-5`}>Continue to date and time</button>
      </section>
    </div>
  );
}
