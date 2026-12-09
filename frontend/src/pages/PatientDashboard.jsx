import { useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Avatar, EmptyState, ErrorState, Skeleton, StatusBadge, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney, formatTime } from '../utils/format.js';

export default function PatientDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(() => client.get('/patients/me/dashboard'), []);
  const [bell, setBell] = useState(false);

  const firstName = user.name.split(' ')[0];
  if (loading) {
    return <div role="status" aria-label="Loading dashboard" className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-48" /></div>;
  }
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const { kpis, nextAppointment: next, recentVisits, notifications } = data;
  const cards = [
    ['Upcoming', kpis.upcomingAppointments, 'appointments'],
    ['Prescriptions', kpis.activePrescriptions, 'active (last 30 days)'],
    ['Lab reports', kpis.labReportsReady, 'ready'],
    ['Medicines', formatMoney(kpis.medicineSpendThisMonth), 'this month'],
  ];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Namaste, {firstName}</h1>
          <p className="mt-1 text-ink-soft">Here is your health summary for today.</p>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setBell((b) => !b)} aria-expanded={bell} aria-controls="notif-panel"
            className="rounded-full bg-brand-wash px-4 py-2 text-sm font-medium text-brand-dark hover:bg-teal-200">
            {notifications.count} notification{notifications.count === 1 ? '' : 's'}
          </button>
          {bell && (
            <div id="notif-panel" className="absolute right-0 z-10 mt-2 w-80 max-w-[85vw] rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
              {notifications.items.length === 0 ? <p className="p-3 text-sm text-ink-soft">You are all caught up.</p> : (
                <ul>{notifications.items.map((n, i) => (
                  <li key={i}><Link to={n.link} className="block rounded px-3 py-2 text-sm hover:bg-slate-50">{n.message}</Link></li>
                ))}</ul>
              )}
            </div>
          )}
        </div>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([label, value, sub]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-4">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{value}</dd>
            <dd className="text-sm text-brand">{sub}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-[3fr,2fr]">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Next appointment</h2>
          {!next ? (
            <div className="mt-3"><EmptyState title="Nothing booked" message="Book a doctor to see your next visit here."
              action={<Link to="/patient/doctors" className={buttonSecondary}>Find a doctor</Link>} /></div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Avatar name={next.doctor.name} />
                <div>
                  <p className="font-semibold">{next.doctor.name}</p>
                  <p className="text-sm text-ink-soft">{next.doctor.specialization} · {formatDate(next.date)}, {formatTime(next.time)}</p>
                  <p className="text-sm text-ink-soft">Reason: {next.reason}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Link to="/patient/appointments" className={buttonSecondary}>View details</Link>
                {next.canReschedule && <Link to={`/patient/appointments/${next.id}/reschedule`} className={buttonSecondary}>Reschedule</Link>}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-lg bg-brand p-5 text-white">
          <h2 className="font-semibold">Quick actions</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-center text-sm font-medium">
            {[['/patient/doctors', 'Book appointment'], ['/patient/pharmacy', 'Order medicine'], ['/patient/lab', 'Book lab test'], ['/patient/lab', 'Download report']].map(([to, label]) => (
              <Link key={label} to={to} className="rounded-md bg-white px-2 py-3 text-brand-dark hover:bg-teal-50">{label}</Link>
            ))}
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Recent visits</h2>
          <Link to="/patient/appointments?view=past" className="text-sm font-medium text-brand underline">View all</Link>
        </div>
        {recentVisits.length === 0 ? <p className="mt-3 text-ink-soft">No past visits yet.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-ink-soft"><tr><th className="py-2 pr-3 font-medium">Date</th><th className="py-2 pr-3 font-medium">Doctor</th><th className="py-2 pr-3 font-medium">Reason</th><th className="py-2 font-medium">Status</th></tr></thead>
              <tbody>
                {recentVisits.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100">
                    <td className="py-2.5 pr-3">{formatDate(a.date)}</td>
                    <td className="py-2.5 pr-3">{a.doctor.name}</td>
                    <td className="py-2.5 pr-3">{a.reason}</td>
                    <td className="py-2.5"><StatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
