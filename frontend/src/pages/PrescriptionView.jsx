import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCart } from '../context/CartContext.jsx';
import { useToast } from '../components/Toast.jsx';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Badge, ErrorState, Skeleton, buttonPrimary, buttonSecondary } from '../components/ui.jsx';
import { formatDate, formatMoney } from '../utils/format.js';

// A print-friendly prescription. "Download / Print PDF" opens the browser's print dialog,
// where "Save as PDF" produces the file. The menu and buttons are hidden in print (print: classes).
export default function PrescriptionView() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(() => client.get(`/prescriptions/${id}`), [id]);
  const base = { DOCTOR: '/doctor', PATIENT: '/patient', ADMIN: '/admin' }[user.role];
  const cart = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  if (loading) return <div role="status" aria-label="Loading prescription" className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  if (error) return (
    <div><ErrorState message={error} onRetry={reload} /><Link to={`${base}/prescriptions`} className="mt-4 inline-block font-medium text-brand underline">Back to prescriptions</Link></div>
  );
  const rx = data.prescription;
  const orderable = rx.items.filter((i) => i.medicine.orderable);
  const orderAll = () => {
    orderable.forEach((i) => cart.add(i.medicine.id, Math.min(i.quantity, i.medicine.stock), rx.id));
    toast.success(`${orderable.length} medicine${orderable.length === 1 ? '' : 's'} added to your cart`);
    navigate('/patient/cart');
  };
  const total = rx.items.reduce((sum, i) => sum + i.medicine.price * i.quantity, 0);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={`${base}/prescriptions`} className="text-sm font-medium text-brand underline">← All prescriptions</Link>
        <div className="flex gap-2">
          {user.role === 'DOCTOR' && <Link to={`/doctor/prescriptions/${rx.id}/edit`} className={buttonSecondary}>Edit</Link>}
          <button type="button" onClick={() => window.print()} className={buttonPrimary}>Download / Print PDF</button>
        </div>
      </div>

      <article className="rounded-lg border border-slate-200 bg-white p-6 print:border-0 print:p-0 md:p-8" aria-label={`Prescription ${rx.id}`}>
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xl font-semibold text-brand">+ MediCare</p>
            <h1 className="sr-only">Prescription #RX-{rx.id}</h1>
            <p className="mt-2 font-semibold">Rx — {rx.doctor.name}</p>
            <p className="text-sm text-ink-soft">{rx.doctor.qualifications} · {rx.doctor.specialization}</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold">#RX-{rx.id}</p>
            <p className="text-ink-soft">Visit: {formatDate(rx.visitDate)}</p>
            <p className="text-ink-soft">Issued: {formatDate(rx.createdAt)}</p>
          </div>
        </header>

        <section className="mt-4 text-sm">
          <p><span className="text-ink-soft">Patient: </span><strong>{rx.patient.name}</strong>
            {[rx.patient.age && `${rx.patient.age} yrs`, rx.patient.gender && rx.patient.gender.toLowerCase(), rx.patient.bloodGroup].filter(Boolean).map((p) => ` · ${p}`).join('')}</p>
          <p><span className="text-ink-soft">Reason for visit: </span>{rx.reason}</p>
          {rx.patient.allergies && <p><span className="text-ink-soft">Allergies: </span>{rx.patient.allergies}</p>}
        </section>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead className="border-b border-slate-300 text-ink-soft">
              <tr><th className="py-2 pr-3 font-medium">Medicine</th><th className="py-2 pr-3 font-medium">Dose</th><th className="py-2 pr-3 font-medium">Frequency</th><th className="py-2 pr-3 font-medium">Duration</th><th className="py-2 pr-3 text-right font-medium">Qty</th><th className="py-2 text-right font-medium print:hidden">Price</th></tr>
            </thead>
            <tbody>
              {rx.items.map((i) => (
                <tr key={i.id} className="border-b border-slate-100">
                  <td className="py-2.5 pr-3 font-medium">{i.medicine.name}
                    <span className="mt-0.5 block print:hidden">
                      {i.medicine.isExpired ? <Badge tone="red">Expired</Badge> : i.medicine.stockStatus === 'OUT_OF_STOCK' ? <Badge tone="red">Out of stock</Badge> : i.medicine.stockStatus === 'LOW_STOCK' ? <Badge tone="amber">Low stock</Badge> : null}
                    </span></td>
                  <td className="py-2.5 pr-3">{i.dose}</td><td className="py-2.5 pr-3">{i.frequency}</td><td className="py-2.5 pr-3">{i.duration}</td>
                  <td className="py-2.5 pr-3 text-right">{i.quantity}</td>
                  <td className="py-2.5 text-right print:hidden">{formatMoney(i.medicine.price * i.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-right text-sm text-ink-soft print:hidden">Estimated medicine cost: <strong className="text-ink">{formatMoney(total)}</strong></p>

        {rx.notes && <p className="mt-5 text-sm"><span className="font-medium">Advice: </span>{rx.notes}</p>}
        <footer className="mt-10 flex justify-end text-sm text-ink-soft">
          <div className="border-t border-slate-400 pt-1 text-center"><p className="font-medium text-ink">{rx.doctor.name}</p><p>Digitally issued by MediCare</p></div>
        </footer>
      </article>

      {user.role === 'PATIENT' && (
        <div className="mt-4 flex flex-wrap items-center gap-3 print:hidden">
          <button type="button" onClick={orderAll} disabled={orderable.length === 0} className={buttonPrimary}>Order medicines</button>
          <p className="text-sm text-ink-soft">
            {orderable.length === 0 ? 'None of these medicines can be ordered right now.'
              : orderable.length < rx.items.length ? `${rx.items.length - orderable.length} item(s) are out of stock or unavailable and will be skipped.`
                : 'Adds everything on this prescription to your cart.'}
          </p>
        </div>
      )}
    </div>
  );
}
