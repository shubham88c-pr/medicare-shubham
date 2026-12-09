import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useToast } from '../components/Toast.jsx';
import StockBadge from '../components/StockBadge.jsx';
import { Badge, ErrorState, Skeleton, StatusBadge, buttonSecondary } from '../components/ui.jsx';
import { downloadFile } from '../utils/download.js';
import { formatDate, formatMoney, formatTime } from '../utils/format.js';

const COLORS = ['#0f766e', '#2563eb', '#f59e0b', '#9333ea', '#dc2626', '#0891b2'];
const EXPORTS = [['appointments', 'Appointments'], ['patients', 'Patients'], ['doctors', 'Doctors'], ['orders', 'Orders'], ['medicines', 'Medicines']];
const compactMoney = (n) => (n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : formatMoney(n));
const ROLE_TONE = { PATIENT: 'blue', DOCTOR: 'green', PHARMACIST: 'amber', ADMIN: 'slate' };

export default function AdminDashboard() {
  const toast = useToast();
  const { data, loading, error, reload } = useApi(() => client.get('/admin/dashboard'), []);
  const [exporting, setExporting] = useState('');

  const exportCsv = async (type) => {
    if (!type) return;
    setExporting(type);
    try { await downloadFile(`/admin/export/${type}`, `medicare-${type}.csv`); toast.success(`${type} exported`); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setExporting(''); }
  };

  if (loading) return <div role="status" aria-label="Loading dashboard" className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-72" /></div>;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const { kpis: k, charts, latestAppointments, lowStock, recentRegistrations } = data;
  const deptTotal = charts.patientsByDepartment.reduce((s, d) => s + d.patients, 0);
  const cards = [
    ['Total patients', k.totalPatients, `+${k.newPatientsThisWeek} this week`],
    ['Doctors', k.doctors, `${k.departments} departments`],
    ['Appointments', k.totalAppointments, `today: ${k.todaysAppointments}`],
    ['Revenue (this month)', compactMoney(k.revenue.thisMonth), `all time ${compactMoney(k.revenue.total)}`],
  ];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Admin overview</h1><p className="mt-1 text-ink-soft">Hospital performance at a glance.</p></div>
        <div>
          <label htmlFor="export" className="sr-only">Export report</label>
          <select id="export" value="" disabled={Boolean(exporting)} onChange={(e) => exportCsv(e.target.value)}
            className="rounded-md border border-brand bg-white px-4 py-2 text-sm font-medium text-brand">
            <option value="">{exporting ? 'Exporting…' : 'Export report (CSV)'}</option>
            {EXPORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <GlobalSearch />

      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value, sub]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-4"><dt className="text-sm text-ink-soft">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd><dd className="text-sm text-brand">{sub}</dd></div>
        ))}
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-3">
          <h2 className="font-semibold">Appointments · last 7 days</h2>
          <div className="mt-4 h-64" role="img" aria-label={`Appointments per day: ${charts.appointmentsLast7Days.map((d) => `${d.label} ${d.count}`).join(', ')}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.appointmentsLast7Days}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tickLine={false} /><YAxis allowDecimals={false} width={30} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(v) => [v, 'Appointments']} />
                <Bar dataKey="count" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="font-semibold">Patients by department</h2>
          {charts.patientsByDepartment.length === 0 ? <p className="mt-4 text-ink-soft">No appointments yet.</p> : (
            <div className="mt-2 flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <div className="relative h-52 w-full sm:w-1/2" role="img" aria-label={`Patients by department: ${charts.patientsByDepartment.map((d) => `${d.department} ${d.patients}`).join(', ')}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={charts.patientsByDepartment} dataKey="patients" nameKey="department" innerRadius="58%" outerRadius="90%" paddingAngle={2}>
                      {charts.patientsByDepartment.map((d, i) => <Cell key={d.department} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-xl font-semibold">{deptTotal}</p>
              </div>
              <ul className="w-full space-y-1 text-sm sm:w-1/2">
                {charts.patientsByDepartment.map((d, i) => (
                  <li key={d.department} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />{d.department}</span><span className="font-medium">{Math.round((d.patients / deptTotal) * 100)}%</span></li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Revenue · last 7 days</h2>
        <div className="mt-4 h-60" role="img" aria-label={`Revenue per day: ${charts.revenueLast7Days.map((d) => `${d.label} ${formatMoney(d.total)}`).join(', ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.revenueLast7Days}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} /><YAxis width={50} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
              <Tooltip formatter={(v) => formatMoney(v)} /><Legend />
              <Line type="monotone" dataKey="consultations" name="Consultations" stroke="#0f766e" strokeWidth={2} dot />
              <Line type="monotone" dataKey="medicines" name="Medicines" stroke="#f59e0b" strokeWidth={2} dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Latest appointments</h2><Link to="/admin/appointments" className="text-sm font-medium text-brand underline">View all</Link></div>
          <ul className="mt-3 divide-y divide-slate-100">
            {latestAppointments.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0"><p className="truncate font-medium">{a.patient}</p><p className="truncate text-ink-soft">{a.doctor} · {formatDate(a.date)}, {formatTime(a.time)}</p></div><StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Low-stock medicines</h2><Link to="/admin/medicines" className="text-sm font-medium text-brand underline">Manage</Link></div>
          {lowStock.length === 0 ? <p className="mt-3 text-ink-soft">Everything is well stocked.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">{lowStock.map((m) => <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="font-medium">{m.name}</span><StockBadge medicine={m} /></li>)}</ul>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="font-semibold">Recent registrations</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-sm">
            <thead className="text-ink-soft"><tr><th className="py-2 font-medium">Name</th><th className="py-2 font-medium">Email</th><th className="py-2 font-medium">Role</th><th className="py-2 font-medium">Joined</th></tr></thead>
            <tbody>{recentRegistrations.map((u) => (
              <tr key={u.id} className="border-t border-slate-100"><td className="py-2.5 font-medium">{u.name}</td><td className="py-2.5">{u.email}</td><td className="py-2.5"><Badge tone={ROLE_TONE[u.role]}>{u.role.charAt(0) + u.role.slice(1).toLowerCase()}</Badge></td><td className="py-2.5">{formatDate(u.createdAt)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// Search across patients/doctors, appointments, medicines, orders and prescriptions in one box.
function GlobalSearch() {
  const [text, setText] = useState('');
  const [state, setState] = useState({ status: 'idle', data: null, error: '' });

  const run = async (e) => {
    e.preventDefault();
    const q = text.trim();
    if (q.length < 2) { setState({ status: 'error', data: null, error: 'Type at least 2 characters' }); return; }
    setState({ status: 'loading', data: null, error: '' });
    try { setState({ status: 'done', data: (await client.get('/admin/search', { params: { q } })).data, error: '' }); }
    catch (err) { setState({ status: 'error', data: null, error: errorMessage(err) }); }
  };
  const d = state.data;
  const groups = d ? [
    ['People', d.users.map((u) => ({ key: `u${u.id}`, text: `${u.name} · ${u.role.toLowerCase()} · ${u.email}`, to: u.role === 'DOCTOR' ? '/admin/doctors' : u.role === 'PATIENT' ? '/admin/patients' : '/admin/staff' }))],
    ['Appointments', d.appointments.map((a) => ({ key: `a${a.id}`, text: `#${a.id} · ${a.patient} with ${a.doctor} · ${formatDate(a.date)}`, to: '/admin/appointments' }))],
    ['Medicines', d.medicines.map((m) => ({ key: `m${m.id}`, text: `${m.name} · ${m.category} · stock ${m.stock}`, to: '/admin/medicines' }))],
    ['Orders', d.orders.map((o) => ({ key: `o${o.id}`, text: `#${o.id} · ${o.patient} · ${o.status.toLowerCase()} · ${formatMoney(o.total)}`, to: '/admin/orders' }))],
    ['Prescriptions', d.prescriptions.map((p) => ({ key: `p${p.id}`, text: `#RX-${p.id} · ${p.patient} by ${p.doctor}`, to: `/admin/prescriptions/${p.id}` }))],
  ].filter(([, items]) => items.length) : [];

  return (
    <div>
      <form role="search" onSubmit={run} className="flex gap-2">
        <label htmlFor="admin-search" className="sr-only">Search across the system</label>
        <input id="admin-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search patients, doctors, appointments, medicines, orders…"
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5" />
        <button type="submit" className={buttonSecondary}>Search</button>
      </form>
      <div aria-live="polite">
        {state.status === 'loading' && <p className="mt-2 text-sm text-ink-soft">Searching…</p>}
        {state.status === 'error' && <p role="alert" className="mt-2 text-sm text-red-700">{state.error}</p>}
        {state.status === 'done' && groups.length === 0 && <p className="mt-2 text-sm text-ink-soft">Nothing found for “{text.trim()}”.</p>}
        {groups.length > 0 && (
          <div className="mt-3 grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2">
            {groups.map(([title, items]) => (
              <div key={title}><h3 className="text-sm font-semibold">{title}</h3>
                <ul className="mt-1 space-y-1">{items.map((i) => <li key={i.key}><Link to={i.to} className="text-sm text-brand hover:underline">{i.text}</Link></li>)}</ul></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
