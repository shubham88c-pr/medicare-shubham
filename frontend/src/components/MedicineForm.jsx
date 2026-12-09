import { useState } from 'react';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import FormField from './FormField.jsx';
import { buttonPrimary, buttonSecondary } from './ui.jsx';

// Add / edit one medicine. Same rules as the API, checked here first for quick feedback.
export default function MedicineForm({ medicine, onSaved, onCancel }) {
  const editing = Boolean(medicine);
  const [form, setForm] = useState({
    name: medicine?.name || '', category: medicine?.category || '', description: medicine?.description || '',
    price: medicine ? String(medicine.price) : '', stock: medicine ? String(medicine.stock) : '',
    expiryDate: medicine?.expiryDate?.slice(0, 10) || '', isActive: medicine ? medicine.isActive : true,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (f) => (e) => { setForm((x) => ({ ...x, [f]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })); setErrors((er) => ({ ...er, [f]: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (form.name.trim().length < 2) found.name = 'Name must be at least 2 characters';
    if (form.category.trim().length < 2) found.category = 'Category is required';
    if (form.price === '' || Number(form.price) < 0 || Number.isNaN(Number(form.price))) found.price = 'Enter a price of 0 or more';
    if (form.stock === '' || !Number.isInteger(Number(form.stock)) || Number(form.stock) < 0) found.stock = 'Stock must be a whole number, 0 or more';
    if (!form.expiryDate) found.expiryDate = 'Expiry date is required';
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true); setFormError('');
    const body = { name: form.name.trim(), category: form.category.trim(), description: form.description.trim(), price: Number(form.price), stock: Number(form.stock), expiryDate: form.expiryDate };
    try {
      const res = editing ? await client.put(`/medicines/${medicine.id}`, { ...body, isActive: form.isActive }) : await client.post('/medicines', body);
      onSaved(res.data.medicine, editing);
    } catch (err) { setErrors(fieldErrors(err)); setFormError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      <form onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-labelledby="med-form-title" className="relative my-8 w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
        <h2 id="med-form-title" className="text-lg font-semibold">{editing ? 'Edit medicine' : 'Add medicine'}</h2>
        {formError && <div role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError}</div>}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><FormField id="m-name" label="Name" value={form.name} onChange={set('name')} error={errors.name} /></div>
          <FormField id="m-cat" label="Category" value={form.category} onChange={set('category')} error={errors.category} />
          <FormField id="m-exp" label="Expiry date" type="date" value={form.expiryDate} onChange={set('expiryDate')} error={errors.expiryDate} />
          <FormField id="m-price" label="Price (₹)" type="number" inputMode="decimal" step="0.01" min="0" value={form.price} onChange={set('price')} error={errors.price} />
          <FormField id="m-stock" label="Stock" type="number" inputMode="numeric" min="0" value={form.stock} onChange={set('stock')} error={errors.stock} />
          <div className="sm:col-span-2">
            <label htmlFor="m-desc" className="mb-1 block text-sm font-medium">Description (optional)</label>
            <textarea id="m-desc" rows={2} maxLength={1000} value={form.description} onChange={set('description')} className="block w-full rounded-md border border-slate-300 px-3 py-2" />
          </div>
          {editing && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.isActive} onChange={set('isActive')} /> Active (inactive medicines are hidden from patients and doctors)</label>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={saving} className={buttonSecondary}>Cancel</button>
          <button type="submit" disabled={saving} className={buttonPrimary}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
