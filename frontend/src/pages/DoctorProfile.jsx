import { Link, useParams } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { WEEKDAY_NAME, WEEKDAY_ORDER, formatDate, formatMoney, formatSlot, formatTime } from '../utils/format.js';
import { Avatar, Badge, EmptyState, ErrorState, Skeleton, Stars, buttonPrimary, buttonSecondary } from '../components/ui.jsx';

export default function DoctorProfile() {
  const { id } = useParams();
  const { data: doc, loading, error, reload } = useApi(() => client.get(`/doctors/${id}`), [id]);

  if (loading) {
    return <div role="status" aria-label="Loading doctor" className="space-y-4"><Skeleton className="h-32" /><Skeleton className="h-48" /></div>;
  }
  if (error) {
    return (
      <div>
        <ErrorState message={error} onRetry={reload} />
        <Link to="/patient/doctors" className="mt-4 inline-block font-medium text-brand underline">Back to doctors</Link>
      </div>
    );
  }

  const weekly = doc.timings.weekly || {};
  return (
    <div>
      <Link to="/patient/doctors" className="text-sm font-medium text-brand underline">← All doctors</Link>

      <section className="mt-4 flex flex-wrap items-start gap-5 rounded-lg border border-slate-200 bg-white p-6">
        <Avatar name={doc.name} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{doc.name}</h1>
            <Badge tone="blue">Verified doctor</Badge>
          </div>
          <p className="font-medium text-brand">{doc.specialization}</p>
          <p className="text-ink-soft">{doc.qualifications} · {doc.experienceYears} years experience</p>
          <div className="mt-2"><Stars rating={doc.rating} count={doc.reviewCount} /></div>
        </div>
        <div className="text-right">
          <p className="text-sm text-ink-soft">Consultation fee</p>
          <p className="text-2xl font-semibold">{formatMoney(doc.consultationFee)}</p>
          <p className="mt-1 text-sm text-ink-soft">Next slot: <span className="font-medium text-ink">{formatSlot(doc.nextAvailable)}</span></p>
          <Link to={`/patient/doctors/${doc.id}/book`} className={`${buttonPrimary} mt-3 inline-block`}>Book appointment</Link>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[3fr,2fr]">
        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="font-semibold">About</h2>
            <p className="mt-2 text-ink-soft">{doc.bio || 'No bio added yet.'}</p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="font-semibold">Patient reviews</h2>
            {doc.reviews.length === 0 ? (
              <p className="mt-2 text-ink-soft">No reviews yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {doc.reviews.map((r) => (
                  <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{r.patientName}</p>
                      <p className="text-xs text-ink-soft">{formatDate(r.createdAt)}</p>
                    </div>
                    <Stars rating={r.rating} />
                    {r.comment && <p className="mt-1 text-sm text-ink-soft">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="h-fit rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="font-semibold">Clinic timings</h2>
          <p className="text-sm text-ink-soft">{doc.timings.slotMinutes || 30}-minute appointments</p>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {WEEKDAY_ORDER.map((d) => (
                <tr key={d} className="border-t border-slate-100">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">{WEEKDAY_NAME[d]}</th>
                  <td className="py-2 text-right text-ink-soft">
                    {(weekly[d] || []).length === 0 ? 'Off' : weekly[d].map(([a, b]) => `${formatTime(a)} – ${formatTime(b)}`).join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
