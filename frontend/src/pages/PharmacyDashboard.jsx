import { Link } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import StockBadge from '../components/StockBadge.jsx';
import { ErrorState, PageHeader, Skeleton, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney } from '../utils/format.js';

export default function PharmacyDashboard() {
  const { data, loading, error, reload } = useApi(() => client.get('/pharmacy/dashboard'), []);

  if (loading) return <div role="status" aria-label="Loading dashboard" className="space-y-4"><Skeleton className="h-10 w-64" /><div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-20" />)}</div><Skeleton className="h-56" /></div>;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const k = data.kpis;
  const cards = [['Active medicines', k.activeMedicines], ['Low stock', k.lowStock], ['Out of stock', k.outOfStock], ['Expired', k.expired], ['Pending orders', k.pendingOrders], ['Delivered today', k.deliveredToday]];
  return (
    <div>
      <PageHeader title="Pharmacy dashboard" subtitle="Stock, expiry and orders at a glance." />

      {k.expired > 0 && (
        <div role="alert" className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <strong>{k.expired} expired medicine{k.expired === 1 ? '' : 's'}</strong> still in the catalogue: {data.expiredMedicines.map((m) => m.name).join(', ')}.
          They cannot be ordered or prescribed. <Link to="/pharmacy/medicines?stock=expired" className="font-medium underline">Review</Link>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-4"><dt className="text-sm text-ink-soft">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd></div>
        ))}
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Low-stock alert (fewer than 10)</h2><Link to="/pharmacy/medicines" className="text-sm font-medium text-brand underline">Manage stock</Link></div>
          {data.stockAlerts.length === 0 ? <p className="mt-3 text-ink-soft">Everything is well stocked.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">
              {data.stockAlerts.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5"><span className="font-medium">{m.name}</span><StockBadge medicine={m} /></li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Pending orders</h2><Link to="/pharmacy/orders?status=PENDING" className="text-sm font-medium text-brand underline">View all</Link></div>
          {data.pendingOrders.length === 0 ? <p className="mt-3 text-ink-soft">No pending orders.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">
              {data.pendingOrders.map((o) => (
                <li key={o.id} className="py-2.5"><p className="font-medium">Order #{o.id} · {o.patient.name}</p><p className="text-sm text-ink-soft">{formatDate(o.createdAt)} · {o.itemCount} item(s) · {formatMoney(o.total)}</p></li>
              ))}
            </ul>
          )}
          <Link to="/pharmacy/orders?status=PENDING" className={`${buttonSecondary} mt-3 inline-block`}>Fulfil orders</Link>
        </section>
      </div>
    </div>
  );
}
