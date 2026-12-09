import { useState } from 'react';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import FormField from '../components/FormField.jsx';
import TimingsEditor from '../components/TimingsEditor.jsx';
import { useToast } from '../components/Toast.jsx';
import { ErrorState, PageHeader, Skeleton, buttonPrimary } from '../components/ui.jsx';
import { validateNewPassword } from '../utils/validation.js';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const selectCls = 'block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5';

export default function Profile() {
  const { data, loading, error, reload } = useApi(() => client.get('/profile'), []);
  if (loading) return <div role="status" aria-label="Loading profile" className="space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-64" /></div>;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <div className="max-w-3xl">
      <PageHeader title="Profile & settings" subtitle={data.user.email} />
      <ProfileForm user={data.user} onSaved={reload} />
      <PasswordForm />
    </div>
  );
}

function ProfileForm({ user }) {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const d = user.doctor; const p = user.patient;
  const [f, setF] = useState({
    name: user.name, phone: user.phone || '',
    specialization: d?.specialization || '', qualifications: d?.qualifications || '', experienceYears: d?.experienceYears ?? '', consultationFee: d?.consultationFee ?? '', bio: d?.bio || '',
    age: p?.age ?? '', gender: p?.gender || '', bloodGroup: p?.bloodGroup || '', address: p?.address || '', allergies: p?.allergies || '', emergencyContact: p?.emergencyContact || '',
  });
  const [timings, setTimings] = useState(d?.timings || null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((er) => ({ ...er, [k]: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (f.name.trim().length < 2) found.name = 'Name must be at least 2 characters';
    if (f.phone && !/^[6-9]\d{9}$/.test(f.phone)) found.phone = 'Phone must be a 10-digit Indian mobile number';
    if (d) {
      if (f.specialization.trim().length < 2) found.specialization = 'Specialization is required';
      if (f.experienceYears === '' || !Number.isInteger(Number(f.experienceYears)) || Number(f.experienceYears) < 0) found.experienceYears = 'Enter whole years, 0 or more';
      if (f.consultationFee === '' || Number(f.consultationFee) < 0) found.consultationFee = 'Enter a fee of 0 or more';
      for (const [day, ranges] of Object.entries(timings.weekly)) if ((ranges || []).some(([a, b]) => !a || !b || a >= b)) found.timings = `Check the ${day.toUpperCase()} hours: the end time must be after the start time`;
    }
    if (p) {
      if (f.age !== '' && (!Number.isInteger(Number(f.age)) || Number(f.age) < 0 || Number(f.age) > 130)) found.age = 'Age must be between 0 and 130';
      if (f.emergencyContact && !/^[6-9]\d{9}$/.test(f.emergencyContact)) found.emergencyContact = 'Enter a 10-digit mobile number';
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true); setFormError('');
    const body = { name: f.name.trim(), phone: f.phone || null };
    if (d) Object.assign(body, { specialization: f.specialization.trim(), qualifications: f.qualifications.trim() || null, experienceYears: Number(f.experienceYears), consultationFee: Number(f.consultationFee), bio: f.bio.trim() || null, timings });
    if (p) Object.assign(body, { age: f.age === '' ? null : Number(f.age), gender: f.gender || null, bloodGroup: f.bloodGroup || null, address: f.address.trim() || null, allergies: f.allergies.trim() || null, emergencyContact: f.emergencyContact || null });
    try {
      const res = await client.put('/profile', body);
      await refreshUser();
      toast.success('Profile saved');
      const n = res.data.appointmentsOutsideNewTimings;
      if (n > 0) toast.info(`${n} existing appointment${n === 1 ? ' falls' : 's fall'} outside your new timings. They are kept; contact those patients if needed.`);
    } catch (err) { setErrors(fieldErrors(err)); setFormError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="font-semibold">Personal details</h2>
      {formError && <div role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError}</div>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <FormField id="p-name" label="Full name" value={f.name} onChange={set('name')} error={errors.name} />
        <FormField id="p-phone" label="Phone" inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} error={errors.phone} />
        {d && (<>
          <FormField id="p-spec" label="Specialization" value={f.specialization} onChange={set('specialization')} error={errors.specialization} />
          <FormField id="p-qual" label="Qualifications" value={f.qualifications} onChange={set('qualifications')} error={errors.qualifications} />
          <FormField id="p-exp" label="Experience (years)" type="number" min="0" value={f.experienceYears} onChange={set('experienceYears')} error={errors.experienceYears} />
          <FormField id="p-fee" label="Consultation fee (₹)" type="number" min="0" value={f.consultationFee} onChange={set('consultationFee')} error={errors.consultationFee} />
          <div className="sm:col-span-2"><label htmlFor="p-bio" className="mb-1 block text-sm font-medium">About you</label><textarea id="p-bio" rows={3} value={f.bio} onChange={set('bio')} className={selectCls} /></div>
          <div className="sm:col-span-2"><TimingsEditor value={timings} onChange={(t) => { setTimings(t); setErrors((er) => ({ ...er, timings: '' })); }} error={errors.timings} /></div>
        </>)}
        {p && (<>
          <FormField id="p-age" label="Age" type="number" min="0" max="130" value={f.age} onChange={set('age')} error={errors.age} />
          <div><label htmlFor="p-gender" className="mb-1 block text-sm font-medium">Gender</label>
            <select id="p-gender" className={selectCls} value={f.gender} onChange={set('gender')}><option value="">Not set</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option></select></div>
          <div><label htmlFor="p-blood" className="mb-1 block text-sm font-medium">Blood group</label>
            <select id="p-blood" className={selectCls} value={f.bloodGroup} onChange={set('bloodGroup')}><option value="">Not set</option>{BLOOD.map((b) => <option key={b}>{b}</option>)}</select></div>
          <FormField id="p-emg" label="Emergency contact" inputMode="numeric" maxLength={10} value={f.emergencyContact} onChange={set('emergencyContact')} error={errors.emergencyContact} />
          <FormField id="p-allergy" label="Allergies" value={f.allergies} onChange={set('allergies')} error={errors.allergies} hint="Your doctor sees this before prescribing." />
          <FormField id="p-addr" label="Address" value={f.address} onChange={set('address')} error={errors.address} />
        </>)}
      </div>
      <button type="submit" disabled={saving} className={`${buttonPrimary} mt-5`}>{saving ? 'Saving…' : 'Save changes'}</button>
    </form>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((er) => ({ ...er, [k]: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!f.currentPassword) found.currentPassword = 'Enter your current password';
    const pw = validateNewPassword(f.newPassword);
    if (pw) found.newPassword = pw;
    if (f.confirm !== f.newPassword) found.confirm = 'Passwords do not match';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true); setFormError('');
    try {
      await client.patch('/auth/password', { currentPassword: f.currentPassword, newPassword: f.newPassword });
      toast.success('Password changed');
      setF({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) { setErrors(fieldErrors(err)); setFormError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
      <h2 className="font-semibold">Change password</h2>
      {formError && <div role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError}</div>}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <FormField id="pw-cur" label="Current password" type="password" autoComplete="current-password" value={f.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} />
        <FormField id="pw-new" label="New password" type="password" autoComplete="new-password" value={f.newPassword} onChange={set('newPassword')} error={errors.newPassword} />
        <FormField id="pw-conf" label="Confirm new password" type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={errors.confirm} />
      </div>
      <button type="submit" disabled={saving} className={`${buttonPrimary} mt-5`}>{saving ? 'Changing…' : 'Change password'}</button>
    </form>
  );
}
