import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import OrderCard from '../components/OrderCard.jsx';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorState, PageHeader, Pagination, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';

const TABS = [['', 'All'], ['PENDING', 'Pending'], ['DELIVERED', 'Delivered'], ['CANCELLED', 'Cancelled']];

export default function PharmacyOrders() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const page = Number(params.get('page') || 1);
  const [text, setText] = useState(q);
  const [toCancel, setToCancel] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const list = useApi(() => client.get('/pharmacy/orders', { params: { status: status || undefined, q: q || undefined, page } }), [status, q, page]);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };
  const run = async (id, request, okMessage) => {
    setBusyId(id);
    try { await request(); toast.success(okMessage); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusyId(null); setToCancel(null); list.reload(); }
  };

  return (
    <div>
      <PageHeader title="Orders" subtitle="Fulfil medicine orders from patients." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Order status" className="flex flex-wrap gap-2">
          {TABS.map(([k, l]) => (
            <button key={l} role="tab" type="button" aria-selected={status === k} onClick={() => change({ status: k, page: '' })}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium ${status === k ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`}>{l}</button>
          ))}
        </div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
          <label htmlFor="po-q" className="sr-only">Search orders</label>
          <input id="po-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Patient name or order #" className="w-56 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
          <button type="submit" className={buttonSecondary}>Search</button>
        </form>
      </div>
      <div className="mt-5">
        {list.loading && <div role="status" aria-label="Loading orders" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && <EmptyState title="No orders found" />}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <ul className="space-y-3">
              {list.data.data.map((o) => (
                <OrderCard key={o.id} order={o} showPatient actions={o.status === 'PENDING' && (
                  <>
                    <button type="button" disabled={busyId === o.id} onClick={() => run(o.id, () => client.patch(`/pharmacy/orders/${o.id}/fulfil`), `Order #${o.id} marked as delivered`)} className={buttonPrimary}>Mark delivered</button>
                    <button type="button" disabled={busyId === o.id} onClick={() => setToCancel(o)} className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50">Cancel</button>
                  </>
                )} />
              ))}
            </ul>
            <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
          </>
        )}
      </div>
      {toCancel && <ConfirmDialog title="Cancel this order?" message={`Order #${toCancel.id} for ${toCancel.patient.name} will be cancelled and the stock returned.`}
        confirmLabel="Cancel order" busy={busyId === toCancel.id} onConfirm={() => run(toCancel.id, () => client.patch(`/orders/${toCancel.id}/cancel`), `Order #${toCancel.id} cancelled`)} onCancel={() => setToCancel(null)} />}
    </div>
  );
}
