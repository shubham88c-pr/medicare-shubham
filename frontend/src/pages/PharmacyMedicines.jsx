import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import MedicineForm from '../components/MedicineForm.jsx';
import StockBadge from '../components/StockBadge.jsx';
import { useToast } from '../components/Toast.jsx';
import { Badge, EmptyState, ErrorState, PageHeader, Pagination, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney } from '../utils/format.js';

const FILTERS = [['', 'All'], ['low', 'Low stock'], ['out', 'Out of stock'], ['expired', 'Expired']];

export default function PharmacyMedicines() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const stock = params.get('stock') || '';
  const showInactive = params.get('inactive') === '1';
  const page = Number(params.get('page') || 1);
  const [text, setText] = useState(q);
  const [form, setForm] = useState(null); // null | 'new' | medicine
  const [toDelete, setToDelete] = useState(null);
  const [restock, setRestock] = useState(null);
  const [qty, setQty] = useState('10');
  const [busy, setBusy] = useState(false);

  const list = useApi(() => client.get('/medicines', { params: { q: q || undefined, stock: stock || undefined, includeInactive: showInactive ? 'true' : undefined, page, limit: 10 } }), [q, stock, showInactive, page]);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };

  const remove = async () => {
    setBusy(true);
    try { await client.delete(`/medicines/${toDelete.id}`); toast.success(`${toDelete.name} deactivated`); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); setToDelete(null); list.reload(); }
  };
  const doRestock = async (e) => {
    e.preventDefault();
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 1) { toast.error('Enter a whole number of 1 or more'); return; }
    setBusy(true);
    try { await client.post(`/medicines/${restock.id}/restock`, { quantity: n }); toast.success(`Added ${n} to ${restock.name}`); setRestock(null); list.reload(); }
    catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Medicines" subtitle="The medicine master list and its stock."
        action={<button type="button" onClick={() => setForm('new')} className={buttonPrimary}>Add medicine</button>} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Stock filter" className="flex flex-wrap gap-2">
          {FILTERS.map(([k, l]) => (
            <button key={l} type="button" aria-pressed={stock === k} onClick={() => change({ stock: k, page: '' })}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium ${stock === k ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`}>{l}</button>
          ))}
          <label className="flex items-center gap-1.5 px-2 text-sm"><input type="checkbox" checked={showInactive} onChange={(e) => change({ inactive: e.target.checked ? '1' : '', page: '' })} /> Show deactivated</label>
        </div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex gap-2">
          <label htmlFor="pm-q" className="sr-only">Search medicines</label>
          <input id="pm-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search name or category" className="w-56 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" />
          <button type="submit" className={buttonSecondary}>Search</button>
        </form>
      </div>

      <div className="mt-5">
        {list.loading && <div role="status" aria-label="Loading medicines" className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && <EmptyState title="No medicines found" />}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="border-b border-slate-200 text-ink-soft"><tr><th className="px-4 py-3 font-medium">Medicine</th><th className="px-4 py-3 font-medium">Price</th><th className="px-4 py-3 font-medium">Stock</th><th className="px-4 py-3 font-medium">Expiry</th><th className="px-4 py-3 text-right font-medium">Actions</th></tr></thead>
                <tbody>
                  {list.data.data.map((m) => (
                    <tr key={m.id} className="border-t border-slate-100">
                      <td className="px-4 py-3"><p className="font-medium">{m.name} {!m.isActive && <Badge tone="slate">Deactivated</Badge>}</p><p className="text-ink-soft">{m.category}</p></td>
                      <td className="px-4 py-3">{formatMoney(m.price)}</td>
                      <td className="px-4 py-3"><StockBadge medicine={m} /></td>
                      <td className="px-4 py-3">{formatDate(m.expiryDate)}</td>
                      <td className="px-4 py-3"><div className="flex justify-end gap-2">
                        <button type="button" onClick={() => { setRestock(m); setQty('10'); }} disabled={!m.isActive} className={buttonSecondary}>Restock</button>
                        <button type="button" onClick={() => setForm(m)} className={buttonSecondary}>Edit</button>
                        {m.isActive && <button type="button" onClick={() => setToDelete(m)} className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50">Deactivate</button>}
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

      {form && <MedicineForm medicine={form === 'new' ? null : form} onCancel={() => setForm(null)}
        onSaved={(m, wasEdit) => { toast.success(wasEdit ? `${m.name} updated` : `${m.name} added`); setForm(null); list.reload(); }} />}
      {toDelete && <ConfirmDialog title="Deactivate this medicine?" message={`${toDelete.name} will be hidden from patients and doctors and cannot be ordered. Old prescriptions and orders keep their history.`}
        confirmLabel="Deactivate" busy={busy} onConfirm={remove} onCancel={() => setToDelete(null)} />}
      {restock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" aria-hidden="true" />
          <form onSubmit={doRestock} role="dialog" aria-modal="true" aria-labelledby="restock-title" className="relative w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
            <h2 id="restock-title" className="text-lg font-semibold">Restock {restock.name}</h2>
            <p className="mt-1 text-sm text-ink-soft">Current stock: {restock.stock}</p>
            <label htmlFor="restock-qty" className="mt-4 block text-sm font-medium">Units to add</label>
            <input id="restock-qty" type="number" min="1" inputMode="numeric" autoFocus value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" />
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setRestock(null)} className={buttonSecondary}>Cancel</button><button type="submit" disabled={busy} className={buttonPrimary}>Add stock</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
