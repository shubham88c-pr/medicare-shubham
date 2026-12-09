import { useState } from 'react';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import FormField from './FormField.jsx';
import { buttonPrimary, buttonSecondary } from './ui.jsx';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const select = 'block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5';

/** Create or edit a doctor, patient or staff account. `kind` is 'DOCTOR' | 'PATIENT' | 'STAFF'. */
export default function UserForm({ kind, user, onSaved, onCancel }) {
  const editing = Boolean(user);
  const d = user?.doctor || {}; const p = user?.patient || {};
  const [f, setF] = useState({
    name: user?.name || '', email: user?.email || '', password: '', phone: user?.phone || '', role: user?.role || 'PHARMACIST',
    specialization: d.specialization || '', qualifications: d.qualifications || '', experienceYears: d.experienceYears ?? '', consultationFee: d.consultationFee ?? '', bio: d.bio || '',
    age: p.age ?? '', gender: p.gender || '', bloodGroup: p.bloodGroup || '', address: p.address || '', allergies: p.allergies || '', emergencyContact: p.emergencyContact || '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((er) => ({ ...er, [k]: '' })); };

  const validate = () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Name must be at least 2 characters';
    if (!editing) {
      if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
      if (f.password.length < 6) e.password = 'Password must be at least 6 characters';
    }
    if (f.phone && !/^[6-9]\d{9}$/.test(f.phone)) e.phone = 'Phone must be a 10-digit Indian mobile number';
    if (kind === 'DOCTOR') {
      if (f.specialization.trim().length < 2) e.specialization = 'Specialization is required';
      if (f.experienceYears === '' || Number(f.experienceYears) < 0 || !Number.isInteger(Number(f.experienceYears))) e.experienceYears = 'Enter whole years, 0 or more';
      if (f.consultationFee === '' || Number(f.consultationFee) < 0) e.consultationFee = 'Enter a fee of 0 or more';
    }
    if (kind === 'PATIENT') {
      if (f.age !== '' && (!Number.isInteger(Number(f.age)) || Number(f.age) < 0 || Number(f.age) > 130)) e.age = 'Age must be between 0 and 130';
      if (f.emergencyContact && !/^[6-9]\d{9}$/.test(f.emergencyContact)) e.emergencyContact = 'Enter a 10-digit mobile number';
    }
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true); setFormError('');
    const base = { name: f.name.trim(), phone: f.phone || null };
    let body; let url;
    if (kind === 'DOCTOR') {
      body = { ...base, specialization: f.specialization.trim(), qualifications: f.qualifications.trim() || null, experienceYears: Number(f.experienceYears), consultationFee: Number(f.consultationFee), bio: f.bio.trim() || null };
      url = '/admin/doctors';
    } else if (kind === 'PATIENT') {
      body = { ...base, age: f.age === '' ? null : Number(f.age), gender: f.gender || null, bloodGroup: f.bloodGroup || null, address: f.address.trim() || null, allergies: f.allergies.trim() || null, emergencyContact: f.emergencyContact || null };
      url = '/admin/patients';
    } else { body = { ...base, role: f.role }; url = '/admin/staff'; }
    try {
      const res = editing ? await client.put(`${url}/${user.id}`, body) : await client.post(url, { ...body, email: f.email.trim(), password: f.password });
      onSaved(res.data.user, editing);
    } catch (err) { setErrors(fieldErrors(err)); setFormError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  const title = `${editing ? 'Edit' : 'Add'} ${kind === 'DOCTOR' ? 'doctor' : kind === 'PATIENT' ? 'patient' : 'staff member'}`;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      <form onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-labelledby="user-form-title" className="relative my-8 w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl">
        <h2 id="user-form-title" className="text-lg font-semibold">{title}</h2>
        {formError && <div role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError}</div>}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <FormField id="u-name" label="Full name" value={f.name} onChange={set('name')} error={errors.name} />
          <FormField id="u-phone" label="Phone (optional)" inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} error={errors.phone} />
          <FormField id="u-email" label="Email" type="email" disabled={editing} value={f.email} onChange={set('email')} error={errors.email} />
          {!editing && <FormField id="u-pass" label="Temporary password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={errors.password} />}
          {kind === 'STAFF' && !editing && (
            <div><label htmlFor="u-role" className="mb-1 block text-sm font-medium">Role</label>
              <select id="u-role" className={select} value={f.role} onChange={set('role')}><option value="PHARMACIST">Pharmacist</option><option value="ADMIN">Admin</option></select></div>
          )}
          {kind === 'DOCTOR' && (<>
            <FormField id="u-spec" label="Specialization" value={f.specialization} onChange={set('specialization')} error={errors.specialization} />
            <FormField id="u-qual" label="Qualifications" value={f.qualifications} onChange={set('qualifications')} error={errors.qualifications} />
            <FormField id="u-exp" label="Experience (years)" type="number" min="0" value={f.experienceYears} onChange={set('experienceYears')} error={errors.experienceYears} />
            <FormField id="u-fee" label="Consultation fee (₹)" type="number" min="0" value={f.consultationFee} onChange={set('consultationFee')} error={errors.consultationFee} />
            <div className="sm:col-span-2"><label htmlFor="u-bio" className="mb-1 block text-sm font-medium">Bio</label><textarea id="u-bio" rows={2} value={f.bio} onChange={set('bio')} className={select} /></div>
          </>)}
          {kind === 'PATIENT' && (<>
            <FormField id="u-age" label="Age" type="number" min="0" max="130" value={f.age} onChange={set('age')} error={errors.age} />
            <div><label htmlFor="u-gender" className="mb-1 block text-sm font-medium">Gender</label>
              <select id="u-gender" className={select} value={f.gender} onChange={set('gender')}><option value="">Not set</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option></select></div>
            <div><label htmlFor="u-blood" className="mb-1 block text-sm font-medium">Blood group</label>
              <select id="u-blood" className={select} value={f.bloodGroup} onChange={set('bloodGroup')}><option value="">Not set</option>{BLOOD.map((b) => <option key={b}>{b}</option>)}</select></div>
            <FormField id="u-emg" label="Emergency contact" inputMode="numeric" maxLength={10} value={f.emergencyContact} onChange={set('emergencyContact')} error={errors.emergencyContact} />
            <FormField id="u-allergy" label="Allergies" value={f.allergies} onChange={set('allergies')} error={errors.allergies} />
            <FormField id="u-addr" label="Address" value={f.address} onChange={set('address')} error={errors.address} />
          </>)}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={saving} className={buttonSecondary}>Cancel</button>
          <button type="submit" disabled={saving} className={buttonPrimary}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
