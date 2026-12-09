import { useState } from 'react';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import useDebounced from '../hooks/useDebounced.js';
import { Badge } from './ui.jsx';
import { formatMoney } from '../utils/format.js';

const STOCK_BADGE = { IN_STOCK: ['green', 'In stock'], LOW_STOCK: ['amber', 'Low stock'], OUT_OF_STOCK: ['red', 'Out of stock'] };

/** Type-ahead search over the medicine master list (the database), used by the prescription editor. */
export default function MedicinePicker({ chosenIds, onPick }) {
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const { data, loading, error } = useApi(() => client.get('/medicines', { params: { q: q || undefined, limit: 8 } }), [q]);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <label htmlFor="med-search" className="mb-1 block text-sm font-medium">Search the medicine list</label>
      <input id="med-search" type="search" value={text} onChange={(e) => setText(e.target.value)}
        placeholder="e.g. Paracetamol, antibiotic" className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
      <div className="mt-3" aria-live="polite">
        {loading && <p className="text-sm text-ink-soft">Searching…</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {data && data.data.length === 0 && <p className="text-sm text-ink-soft">No medicines match “{q}”.</p>}
        {data && data.data.length > 0 && (
          <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
            {data.data.map((m) => {
              const added = chosenIds.includes(m.id);
              const [tone, label] = STOCK_BADGE[m.stockStatus];
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{m.name} <span className="font-normal text-ink-soft">· {m.category} · {formatMoney(m.price)}</span></p>
                    <p className="mt-0.5 flex gap-1.5">{m.isExpired ? <Badge tone="red">Expired</Badge> : <Badge tone={tone}>{label}</Badge>}</p>
                  </div>
                  <button type="button" disabled={added || m.isExpired} onClick={() => onPick(m)}
                    className="shrink-0 rounded-md border border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand-wash disabled:cursor-not-allowed disabled:border-slate-300 disabled:text-slate-400 disabled:hover:bg-transparent">
                    {added ? 'Added' : m.isExpired ? 'Expired' : 'Add'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
