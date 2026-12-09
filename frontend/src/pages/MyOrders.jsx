import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import OrderCard from '../components/OrderCard.jsx';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorState, PageHeader, Pagination, Skeleton, buttonPrimary } from '../components/ui.jsx';

const TABS = [['', 'All'], ['PENDING', 'Pending'], ['DELIVERED', 'Delivered'], ['CANCELLED', 'Cancelled']];

export default function MyOrders() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const page = Number(params.get('page') || 1);
  const list = useApi(() => client.get('/orders/mine', { params: { status: status || undefined, page } }), [status, page]);
  const [toCancel, setToCancel] = useState(null);
  const [busy, setBusy] = useState(false);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };
  const cancel = async () => {
    setBusy(true);
    try { await client.patch(`/orders/${toCancel.id}/cancel`); toast.success(`Order #${toCancel.id} cancelled`); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); setToCancel(null); list.reload(); }
  };

  return (
    <div>
      <PageHeader title="My orders" subtitle="Medicine orders and their status." action={<Link to="/patient/pharmacy" className={buttonPrimary}>Order medicines</Link>} />
      <div role="tablist" aria-label="Order status" className="mb-5 flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <button key={l} role="tab" type="button" aria-selected={status === k} onClick={() => change({ status: k, page: '' })}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium ${status === k ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`}>{l}</button>
        ))}
      </div>
      {list.loading && <div role="status" aria-label="Loading orders" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
      {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      {!list.loading && !list.error && list.data.data.length === 0 && <EmptyState title="No orders" message="Orders you place will appear here." />}
      {!list.loading && !list.error && list.data.data.length > 0 && (
        <>
          <ul className="space-y-3">
            {list.data.data.map((o) => (
              <OrderCard key={o.id} order={o} actions={o.status === 'PENDING' && (
                <button type="button" onClick={() => setToCancel(o)} className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50">Cancel order</button>
              )} />
            ))}
          </ul>
          <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
        </>
      )}
      {toCancel && <ConfirmDialog title="Cancel this order?" message={`Order #${toCancel.id} will be cancelled and the medicines returned to stock.`}
        confirmLabel="Cancel order" busy={busy} onConfirm={cancel} onCancel={() => setToCancel(null)} />}
    </div>
  );
}
