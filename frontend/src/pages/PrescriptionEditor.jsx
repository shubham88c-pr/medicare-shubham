import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import MedicinePicker from '../components/MedicinePicker.jsx';
import LabOrderPanel from '../components/LabOrderPanel.jsx';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorState, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate } from '../utils/format.js';

const FREQUENCIES = ['Once daily', 'Twice daily', 'Three times daily', 'Once at night', 'Every 8 hours', 'Only when needed'];

// One screen for both writing a new prescription (from a completed visit) and editing an existing one.
export default function PrescriptionEditor({ mode }) {
  const params = useParams();
  const editing = mode === 'edit';
  const source = useApi(
    () => client.get(editing ? `/prescriptions/${params.id}` : `/appointments/${params.appointmentId}`),
    [params.id, params.appointmentId, mode]);

  if (source.loading) return <div role="status" aria-label="Loading" className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  if (source.error) return <ErrorState message={source.error} onRetry={source.reload} />;

  if (!editing) {
    const appt = source.data.appointment;
    if (appt.prescriptionId) return <Navigate to={`/doctor/prescriptions/${appt.prescriptionId}/edit`} replace />;
    if (appt.status !== 'COMPLETED') {
      return (
        <EmptyState title="Complete the visit first"
          message="A prescription can only be written once the visit has been marked as completed."
          action={<Link to="/doctor" className={buttonPrimary}>Back to today's queue</Link>} />
      );
    }
    return <Editor appointment={appt} initial={null} />;
  }
  const rx = source.data.prescription;
  return <Editor prescription={rx} initial={rx} appointment={{ id: rx.appointmentId, date: rx.visitDate, patient: rx.patient, reason: rx.reason }} />;
}

function Editor({ appointment, prescription, initial }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [rows, setRows] = useState(() => (initial ? initial.items.map((i) => ({
    medicineId: i.medicine.id, name: i.medicine.name, category: i.medicine.category,
    dose: i.dose, frequency: i.frequency, duration: i.duration, quantity: String(i.quantity),
  })) : []));
  const [notes, setNotes] = useState(initial?.notes || '');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPicker, setShowPicker] = useState(!initial);

  const addMedicine = (m) => {
    setRows((r) => [...r, { medicineId: m.id, name: m.name, category: m.category, dose: '1 tab', frequency: 'Twice daily', duration: '5 days', quantity: '10' }]);
    setErrors((e) => ({ ...e, items: '' }));
  };
  const setCell = (index, field) => (e) => {
    setRows((r) => r.map((row, i) => (i === index ? { ...row, [field]: e.target.value } : row)));
    setErrors((er) => ({ ...er, [`items.${index}.${field}`]: '' }));
  };
  const removeRow = (index) => setRows((r) => r.filter((_, i) => i !== index));

  const validate = () => {
    const found = {};
    if (rows.length === 0) found.items = 'Add at least one medicine';
    rows.forEach((row, i) => {
      if (!row.dose.trim()) found[`items.${i}.dose`] = 'Dose is required';
      if (!row.frequency.trim()) found[`items.${i}.frequency`] = 'Frequency is required';
      if (!row.duration.trim()) found[`items.${i}.duration`] = 'Duration is required';
      const q = Number(row.quantity);
      if (!Number.isInteger(q) || q < 1) found[`items.${i}.quantity`] = 'Quantity must be 1 or more';
    });
    if (notes.length > 1000) found.notes = 'Advice is too long (1000 characters max)';
    return found;
  };

  const save = async () => {
    const found = validate();
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length) return;
    setSaving(true);
    const items = rows.map((r) => ({ medicineId: r.medicineId, dose: r.dose.trim(), frequency: r.frequency.trim(), duration: r.duration.trim(), quantity: Number(r.quantity) }));
    try {
      const res = prescription
        ? await client.put(`/prescriptions/${prescription.id}`, { notes: notes.trim(), items })
        : await client.post('/prescriptions', { appointmentId: appointment.id, notes: notes.trim(), items });
      toast.success('Prescription saved');
      navigate(`/doctor/prescriptions/${res.data.prescription.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cell = (i, field, label, props = {}) => (
    <div>
      <label htmlFor={`${field}-${i}`} className="sr-only">{label} for {rows[i].name}</label>
      <input id={`${field}-${i}`} value={rows[i][field]} onChange={setCell(i, field)} placeholder={label}
        aria-invalid={errors[`items.${i}.${field}`] ? 'true' : undefined}
        className={`block w-full rounded-md border bg-white px-2.5 py-2 text-sm ${errors[`items.${i}.${field}`] ? 'border-red-500' : 'border-slate-300'}`} {...props} />
      {errors[`items.${i}.${field}`] && <p role="alert" className="mt-0.5 text-xs text-red-700">{errors[`items.${i}.${field}`]}</p>}
    </div>
  );

  return (
    <div>
      <Link to="/doctor" className="text-sm font-medium text-brand underline">← Today's queue</Link>
      <h1 className="mt-3 text-2xl font-semibold">{prescription ? `Edit prescription #RX-${prescription.id}` : 'Write prescription'}</h1>
      <p className="mt-1 text-ink-soft">
        Patient: <strong className="text-ink">{appointment.patient.name}</strong>
        {appointment.patient.age ? ` · ${appointment.patient.age} yrs` : ''} · Visit on {formatDate(appointment.date)} · {appointment.reason}
      </p>
      {appointment.patient.allergies && (
        <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">Allergies on file: {appointment.patient.allergies}</p>
      )}
      {formError && <div role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</div>}

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Medicines</h2>
          <button type="button" onClick={() => setShowPicker((s) => !s)} aria-expanded={showPicker} className={buttonSecondary}>{showPicker ? 'Hide search' : 'Add medicine +'}</button>
        </div>
        {showPicker && <div className="mt-4"><MedicinePicker chosenIds={rows.map((r) => r.medicineId)} onPick={addMedicine} /></div>}
        {errors.items && <p role="alert" className="mt-3 text-sm text-red-700">{errors.items}</p>}

        {rows.length === 0 ? <p className="mt-4 text-ink-soft">No medicines added yet. Use the search above.</p> : (
          <ul className="mt-4 space-y-3">
            {rows.map((row, i) => (
              <li key={row.medicineId} className="rounded-md border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium">{row.name} <span className="text-sm font-normal text-ink-soft">· {row.category}</span></p>
                  <button type="button" onClick={() => removeRow(i)} aria-label={`Remove ${row.name}`} className="text-sm font-medium text-red-700 hover:underline">Remove</button>
                </div>
                {errors[`items.${i}.medicineId`] && <p role="alert" className="mt-1 text-sm text-red-700">{errors[`items.${i}.medicineId`]}</p>}
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {cell(i, 'dose', 'Dose')}
                  <div>
                    <label htmlFor={`frequency-${i}`} className="sr-only">Frequency for {row.name}</label>
                    <input id={`frequency-${i}`} list="frequency-options" value={row.frequency} onChange={setCell(i, 'frequency')} placeholder="Frequency"
                      aria-invalid={errors[`items.${i}.frequency`] ? 'true' : undefined}
                      className={`block w-full rounded-md border bg-white px-2.5 py-2 text-sm ${errors[`items.${i}.frequency`] ? 'border-red-500' : 'border-slate-300'}`} />
                    {errors[`items.${i}.frequency`] && <p role="alert" className="mt-0.5 text-xs text-red-700">{errors[`items.${i}.frequency`]}</p>}
                  </div>
                  {cell(i, 'duration', 'Duration')}
                  {cell(i, 'quantity', 'Quantity', { type: 'number', min: 1, inputMode: 'numeric' })}
                </div>
              </li>
            ))}
          </ul>
        )}
        <datalist id="frequency-options">{FREQUENCIES.map((f) => <option key={f} value={f} />)}</datalist>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <label htmlFor="advice" className="font-semibold">Advice</label>
        <textarea id="advice" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Drink warm water. Review after 3 days if fever persists."
          className="mt-2 block w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
        {errors.notes && <p role="alert" className="mt-1 text-sm text-red-700">{errors.notes}</p>}
      </section>

      <LabOrderPanel appointmentId={appointment.id} />

      <div className="mt-6 flex gap-3">
        <button type="button" onClick={save} disabled={saving} className={buttonPrimary}>{saving ? 'Saving…' : 'Save prescription'}</button>
        <Link to="/doctor" className={buttonSecondary}>Cancel</Link>
      </div>
    </div>
  );
}
