import { useEffect, useRef } from 'react';
import { buttonSecondary } from './ui.jsx';

// A small accessible confirmation dialog: focus moves into it, Escape closes it.
export default function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'Keep it', busy, tone = 'danger', onConfirm, onCancel }) {
  const cancelRef = useRef(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const confirmClass = tone === 'danger' ? 'bg-red-700 hover:bg-red-800' : 'bg-brand hover:bg-brand-dark';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="dlg-title" className="relative w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
        <h2 id="dlg-title" className="text-lg font-semibold">{title}</h2>
        <p className="mt-2 text-ink-soft">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={busy} className={buttonSecondary}>{cancelLabel}</button>
          <button type="button" onClick={onConfirm} disabled={busy}
            className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${confirmClass}`}>
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
