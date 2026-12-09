import { useState } from 'react';
import client from '../api/client.js';
import { Badge, buttonSecondary } from './ui.jsx';
import { formatDate, formatMoney } from '../utils/format.js';

const TONE = { PENDING: 'amber', DELIVERED: 'green', CANCELLED: 'red' };
const LABEL = { PENDING: 'Pending', DELIVERED: 'Delivered', CANCELLED: 'Cancelled' };

/** One order row that loads its medicines only when opened. `actions` renders buttons for the viewer's role. */
export default function OrderCard({ order, showPatient, actions }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');

  const toggle = async () => {
    setOpen((o) => !o);
    if (!detail && !open) {
      try { setDetail((await client.get(`/orders/${order.id}`)).data.order); } catch { setError('Could not load the items'); }
    }
  };

  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">Order #{order.id}</p><Badge tone={TONE[order.status]}>{LABEL[order.status]}</Badge>
          </div>
          <p className="text-sm text-ink-soft">
            {showPatient && <>{order.patient.name} · </>}{formatDate(order.createdAt)} · {order.itemCount} item{order.itemCount === 1 ? '' : 's'} · <strong className="text-ink">{formatMoney(order.total)}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {actions}
          <button type="button" onClick={toggle} aria-expanded={open} className={buttonSecondary}>{open ? 'Hide items' : 'View items'}</button>
        </div>
      </div>
      {open && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          {!detail && !error && <p className="text-sm text-ink-soft">Loading…</p>}
          {detail && (
            <table className="w-full text-left text-sm">
              <thead className="text-ink-soft"><tr><th className="py-1 font-medium">Medicine</th><th className="py-1 text-right font-medium">Qty</th><th className="py-1 text-right font-medium">Price</th><th className="py-1 text-right font-medium">Total</th></tr></thead>
              <tbody>{detail.items.map((i) => (
                <tr key={i.id} className="border-t border-slate-100"><td className="py-1.5">{i.name}</td><td className="py-1.5 text-right">{i.quantity}</td><td className="py-1.5 text-right">{formatMoney(i.unitPrice)}</td><td className="py-1.5 text-right">{formatMoney(i.lineTotal)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
    </li>
  );
}
