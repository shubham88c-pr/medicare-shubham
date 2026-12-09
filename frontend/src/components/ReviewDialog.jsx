import { useState } from 'react';
import client, { errorMessage } from '../api/client.js';
import { buttonPrimary, buttonSecondary } from './ui.jsx';

// Rate a completed visit: 1 to 5 stars and an optional comment.
export default function ReviewDialog({ appointment, onDone, onCancel }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) { setError('Choose a rating from 1 to 5'); return; }
    setSaving(true); setError('');
    try { await client.post('/reviews', { appointmentId: appointment.id, rating, comment: comment.trim() || undefined }); onDone(); }
    catch (err) { setError(errorMessage(err)); setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" aria-hidden="true" />
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="rv-title" className="relative w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
        <h2 id="rv-title" className="text-lg font-semibold">Rate your visit</h2>
        <p className="text-sm text-ink-soft">{appointment.doctor.name}</p>
        <fieldset className="mt-4"><legend className="sr-only">Rating</legend>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer">
                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => { setRating(n); setError(''); }} className="peer sr-only" />
                <span aria-hidden="true" className={`text-3xl peer-focus-visible:outline peer-focus-visible:outline-2 ${n <= rating ? 'text-amber-500' : 'text-slate-300'}`}>★</span>
                <span className="sr-only">{n} star{n > 1 ? 's' : ''}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label htmlFor="rv-comment" className="mt-3 block text-sm font-medium">Comment (optional)</label>
        <textarea id="rv-comment" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" />
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={onCancel} disabled={saving} className={buttonSecondary}>Cancel</button><button type="submit" disabled={saving} className={buttonPrimary}>{saving ? 'Sending…' : 'Submit review'}</button></div>
      </form>
    </div>
  );
}
