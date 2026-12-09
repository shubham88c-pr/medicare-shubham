import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import client, { errorMessage, fieldErrors } from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useCart } from '../context/CartContext.jsx';
import { useToast } from '../components/Toast.jsx';
import StockBadge from '../components/StockBadge.jsx';
import { EmptyState, ErrorState, PageHeader, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatMoney } from '../utils/format.js';

export default function Cart() {
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const ids = cart.items.map((i) => i.medicineId).join(',');
  // fresh prices and stock for whatever is in the cart
  const meds = useApi(() => (ids ? client.get('/medicines', { params: { ids, limit: 50 } }) : Promise.resolve({ data: { data: [] } })), [ids]);
  const [placing, setPlacing] = useState(false);
  const [formError, setFormError] = useState('');
  const [lineErrors, setLineErrors] = useState({});

  if (cart.items.length === 0) {
    return (
      <div>
        <PageHeader title="Your cart" />
        <EmptyState title="Your cart is empty" message="Add medicines from the pharmacy to place an order."
          action={<Link to="/patient/pharmacy" className={buttonPrimary}>Browse pharmacy</Link>} />
      </div>
    );
  }
  if (meds.loading) return <div role="status" aria-label="Loading cart" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>;
  if (meds.error) return <ErrorState message={meds.error} onRetry={meds.reload} />;

  const byId = new Map(meds.data.data.map((m) => [m.id, m]));
  const lines = cart.items.map((i) => ({ ...i, medicine: byId.get(i.medicineId) }));
  const problem = (l) => {
    if (!l.medicine || !l.medicine.isActive) return 'No longer available';
    if (l.medicine.isExpired) return 'Expired';
    if (l.medicine.stock === 0) return 'Out of stock';
    if (l.quantity > l.medicine.stock) return `Only ${l.medicine.stock} left`;
    return '';
  };
  const blocked = lines.some(problem);
  const total = lines.reduce((s, l) => s + (l.medicine ? l.medicine.price * l.quantity : 0), 0);

  const placeOrder = async () => {
    setPlacing(true); setFormError(''); setLineErrors({});
    try {
      const res = await client.post('/orders', {
        items: cart.items.map((i) => ({ medicineId: i.medicineId, quantity: i.quantity })),
        prescriptionId: cart.prescriptionId || undefined,
      });
      cart.clear();
      toast.success(`Order #${res.data.order.id} placed`);
      navigate('/patient/orders', { replace: true });
    } catch (err) {
      const fe = fieldErrors(err);
      setLineErrors(fe);
      setFormError(errorMessage(err));
      meds.reload(); // the numbers on screen may be out of date: that is likely why it failed
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div>
      <PageHeader title="Your cart" action={<Link to="/patient/pharmacy" className={buttonSecondary}>Keep shopping</Link>} />
      {formError && <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{formError}</div>}
      <ul className="space-y-3">
        {lines.map((l, idx) => {
          const m = l.medicine;
          const p = problem(l) || lineErrors[`items.${idx}.quantity`];
          return (
            <li key={l.medicineId} className={`rounded-lg border bg-white p-4 sm:flex sm:items-center sm:justify-between sm:gap-4 ${p ? 'border-red-300' : 'border-slate-200'}`}>
              <div className="min-w-0">
                <p className="font-semibold">{m ? m.name : `Medicine #${l.medicineId}`}</p>
                {m && <p className="text-sm text-ink-soft">{formatMoney(m.price)} each · <StockBadge medicine={m} /></p>}
                {p && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{p}</p>}
              </div>
              <div className="mt-3 flex items-center gap-3 sm:mt-0">
                <div className="flex items-center rounded-md border border-slate-300">
                  <button type="button" aria-label={`Decrease quantity of ${m?.name}`} disabled={l.quantity <= 1} onClick={() => cart.setQuantity(l.medicineId, l.quantity - 1)} className="px-3 py-1.5 disabled:opacity-40">−</button>
                  <span aria-live="polite" className="min-w-8 text-center text-sm font-medium">{l.quantity}</span>
                  <button type="button" aria-label={`Increase quantity of ${m?.name}`} disabled={!m || l.quantity >= Math.min(100, m.stock)} onClick={() => cart.setQuantity(l.medicineId, l.quantity + 1)} className="px-3 py-1.5 disabled:opacity-40">+</button>
                </div>
                <p className="w-20 text-right font-semibold">{m ? formatMoney(m.price * l.quantity) : '—'}</p>
                <button type="button" onClick={() => cart.remove(l.medicineId)} className="text-sm font-medium text-red-700 hover:underline">Remove</button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-slate-900 px-5 py-4 text-white">
        <p className="text-lg font-semibold">Total: {formatMoney(total)}</p>
        <button type="button" onClick={placeOrder} disabled={placing || blocked}
          className="rounded-md bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-teal-400 disabled:opacity-50">
          {placing ? 'Placing order…' : blocked ? 'Fix the items marked in red' : 'Place order'}
        </button>
      </div>
      <p className="mt-2 text-sm text-ink-soft">Payment is simulated: the order is placed as pending and the pharmacist marks it delivered.</p>
    </div>
  );
}
