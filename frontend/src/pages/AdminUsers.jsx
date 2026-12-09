import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import UserForm from '../components/UserForm.jsx';
import { useToast } from '../components/Toast.jsx';
import { Badge, EmptyState, ErrorState, PageHeader, Pagination, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney } from '../utils/format.js';

const CONFIG = {
  DOCTOR: { title: 'Doctors', noun: 'doctor', role: 'DOCTOR', hint: 'Doctor accounts are created here, never through public sign-up.' },
  PATIENT: { title: 'Patients', noun: 'patient', role: 'PATIENT', hint: 'Patients normally register themselves; the front desk can also add them.' },
  STAFF: { title: 'Staff', noun: 'staff member', role: '', hint: 'Pharmacists and administrators.' },
};

export default function AdminUsers({ kind }) {
  const cfg = CONFIG[kind];
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = params.get('status') || '';
  const staffRole = params.get('role') || '';
  const page = Number(params.get('page') || 1);
  const [text, setText] = useState(q);
  const [form, setForm] = useState(null); // null | 'new' | user
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const roleFilter = kind === 'STAFF' ? staffRole : cfg.role;
  const list = useApi(() => client.get('/admin/users', { params: { role: roleFilter || undefined, q: q || undefined, status: status || undefined, page, limit: 10 } }), [kind, roleFilter, q, status, page]);
  const staffOnly = (rows) => (kind === 'STAFF' ? rows.filter((u) => u.role === 'PHARMACIST' || u.role === 'ADMIN') : rows);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };

  const toggle = async () => {
    setBusy(true);
    const activate = !target.isActive;
    try {
      const res = await client.patch(`/admin/users/${target.id}/status`, { active: activate });
      const n = res.data.affectedUpcomingAppointments;
      toast.success(activate ? `${target.name} activated` : `${target.name} deactivated${n ? `. ${n} upcoming appointment(s) need to be rebooked.` : ''}`);
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); setTarget(null); list.reload(); }
  };

  const rows = list.data ? staffOnly(list.data.data) : [];
  return (
    <div>
      <PageHeader title={cfg.title} subtitle={cfg.hint} action={<button type="button" onClick={() => setForm('new')} className={buttonPrimary}>Add {cfg.noun}</button>} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <label htmlFor="au-status" className="sr-only">Status</label>
          <select id="au-status" value={status} onChange={(e) => change({ status: e.target.value, page: '' })} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Deactivated</option>
          </select>
          {kind === 'STAFF' && (<>
            <label htmlFor="au-role" className="sr-only">Role</label>
            <select id="au-role" value={staffRole} onChange={(e) => change({ role: e.target.value, page: '' })} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Pharmacists and admins</option><option value="PHARMACIST">Pharmacists</option><option value="ADMIN">Admins</option>
            </select></>)}
        </div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
          <label htmlFor="au-q" className="sr-only">Search {cfg.title.toLowerCase()}</label>
          <input id="au-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search name, email or phone" className="w-60 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
          <button type="submit" className={buttonSecondary}>Search</button>
        </form>
      </div>

      <div className="mt-5">
        {list.loading && <div role="status" aria-label="Loading" className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && rows.length === 0 && <EmptyState title={`No ${cfg.title.toLowerCase()} found`} />}
        {!list.loading && !list.error && rows.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <thead className="border-b border-slate-200 text-ink-soft"><tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">{kind === 'DOCTOR' ? 'Specialization' : kind === 'PATIENT' ? 'Details' : 'Role'}</th>
                  {kind === 'DOCTOR' && <th className="px-4 py-3 font-medium">Fee</th>}
                  <th className="px-4 py-3 font-medium">Joined</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Actions</th></tr></thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.id} className="border-t border-slate-100">
                      <td className="px-4 py-3"><p className="font-medium">{u.name}</p><p className="text-ink-soft">{u.email}</p></td>
                      <td className="px-4 py-3">{kind === 'DOCTOR' ? u.doctor?.specialization : kind === 'PATIENT' ? [u.patient?.age && `${u.patient.age} yrs`, u.patient?.gender?.toLowerCase(), u.patient?.bloodGroup].filter(Boolean).join(' · ') || '—' : u.role.charAt(0) + u.role.slice(1).toLowerCase()}</td>
                      {kind === 'DOCTOR' && <td className="px-4 py-3">{formatMoney(u.doctor?.consultationFee)}</td>}
                      <td className="px-4 py-3">{formatDate(u.createdAt)}</td>
                      <td className="px-4 py-3">{u.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}</td>
                      <td className="px-4 py-3"><div className="flex justify-end gap-2">
                        {u.role !== 'PHARMACIST' && u.role !== 'ADMIN' && <button type="button" onClick={() => setForm(u)} className={buttonSecondary}>Edit</button>}
                        <button type="button" onClick={() => setTarget(u)} className={u.isActive ? 'rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50' : buttonSecondary}>{u.isActive ? 'Deactivate' : 'Activate'}</button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
          </>
        )}
      </div>

      {form && <UserForm kind={kind} user={form === 'new' ? null : form} onCancel={() => setForm(null)}
        onSaved={(u, wasEdit) => { toast.success(`${u.name} ${wasEdit ? 'updated' : 'added'}`); setForm(null); list.reload(); }} />}
      {target && (
        <ConfirmDialog tone={target.isActive ? 'danger' : 'primary'}
          title={`${target.isActive ? 'Deactivate' : 'Activate'} ${target.name}?`}
          message={target.isActive
            ? `${target.name} will be signed out and unable to log in${target.role === 'DOCTOR' ? ', and will disappear from doctor search. Existing appointments are kept' : ''}.`
            : `${target.name} will be able to log in again${target.role === 'DOCTOR' ? ' and will appear in doctor search' : ''}.`}
          confirmLabel={target.isActive ? 'Deactivate' : 'Activate'} cancelLabel="Cancel" busy={busy} onConfirm={toggle} onCancel={() => setTarget(null)} />
      )}
    </div>
  );
}
