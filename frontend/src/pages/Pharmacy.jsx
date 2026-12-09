import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useCart } from '../context/CartContext.jsx';
import { useToast } from '../components/Toast.jsx';
import StockBadge from '../components/StockBadge.jsx';
import { CardSkeletons, EmptyState, ErrorState, PageHeader, Pagination, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatMoney } from '../utils/format.js';

export default function Pharmacy() {
  const toast = useToast();
  const cart = useCart();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const page = Number(params.get('page') || 1);
  const [text, setText] = useState(q);

  const categories = useApi(() => client.get('/medicines/categories'), []);
  const list = useApi(() => client.get('/medicines', { params: { q: q || undefined, category: category || undefined, page, limit: 12 } }), [q, category, page]);

  const change = (patch) => {
    const next = { ...Object.fromEntries(params), ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    setParams(next);
  };
  const inCart = (id) => cart.items.find((i) => i.medicineId === id)?.quantity || 0;

  return (
    <div>
      <PageHeader title="Pharmacy" subtitle="Order medicines. Stock is checked again when you place the order."
        action={<Link to="/patient/cart" className={buttonPrimary}>View cart{cart.count ? ` (${cart.count})` : ''}</Link>} />

      <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim(), page: '' }); }} className="flex flex-wrap gap-2">
        <label htmlFor="med-q" className="sr-only">Search medicines</label>
        <input id="med-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search medicines or category"
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5" />
        <label htmlFor="med-cat" className="sr-only">Category</label>
        <select id="med-cat" value={category} onChange={(e) => change({ category: e.target.value, page: '' })} className="rounded-md border border-slate-300 bg-white px-3 py-2.5">
          <option value="">All categories</option>
          {(categories.data?.data || []).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button type="submit" className={buttonSecondary}>Search</button>
      </form>

      <div className="mt-6">
        {list.loading && <CardSkeletons count={6} />}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && (
          <EmptyState title="No medicines found" message="Try another name or category." />
        )}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.data.data.map((m) => (
                <li key={m.id} className="flex flex-col rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><h2 className="font-semibold">{m.name}</h2><p className="text-sm text-ink-soft">{m.category}</p></div>
                    <p className="font-semibold">{formatMoney(m.price)}</p>
                  </div>
                  {m.description && <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{m.description}</p>}
                  <div className="mt-3"><StockBadge medicine={m} /></div>
                  <div className="mt-auto flex items-center gap-3 pt-4">
                    <button type="button" disabled={!m.orderable || inCart(m.id) >= m.stock}
                      onClick={() => { cart.add(m.id, 1); toast.success(`${m.name} added to cart`); }} className={`${buttonPrimary} flex-1`}>
                      {!m.orderable ? (m.isExpired ? 'Expired' : 'Unavailable') : inCart(m.id) >= m.stock ? 'Max in cart' : 'Add to cart'}
                    </button>
                    {inCart(m.id) > 0 && <span className="text-sm text-ink-soft">{inCart(m.id)} in cart</span>}
                  </div>
                </li>
              ))}
            </ul>
            <Pagination pagination={list.data.pagination} onPage={(p) => change({ page: String(p) })} />
          </>
        )}
      </div>
    </div>
  );
}
