// Small shared pieces so every screen handles loading, empty and error states the same way.
import { initials } from '../utils/format.js';

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-soft">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-slate-200 ${className}`} />;
}

export function CardSkeletons({ count = 6 }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex gap-3"><Skeleton className="h-11 w-11 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>
          <Skeleton className="mt-5 h-3 w-full" /><Skeleton className="mt-2 h-3 w-4/5" />
          <div className="mt-5 flex gap-2"><Skeleton className="h-9 flex-1" /><Skeleton className="h-9 flex-1" /></div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, message, action }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <p className="text-lg font-medium">{title}</p>
      {message && <p className="mx-auto mt-1 max-w-md text-ink-soft">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-6 py-8 text-center">
      <p className="font-medium text-red-900">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-3 rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-900 hover:bg-red-100">
          Try again
        </button>
      )}
    </div>
  );
}

export function Avatar({ name, size = 'md' }) {
  const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-11 w-11 text-base', lg: 'h-20 w-20 text-2xl' };
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand font-semibold text-white ${sizes[size]}`}>
      {initials(name)}
    </span>
  );
}

export function Stars({ rating, count }) {
  const rounded = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Rated ${Number(rating).toFixed(1)} out of 5`}>
      <span aria-hidden="true" className="text-amber-500">
        {'★'.repeat(rounded)}<span className="text-slate-300">{'★'.repeat(5 - rounded)}</span>
      </span>
      <span className="text-sm font-medium">{Number(rating).toFixed(1)}</span>
      {count !== undefined && <span className="text-sm text-ink-soft">({count})</span>}
    </span>
  );
}

const BADGE = {
  green: 'bg-emerald-100 text-emerald-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-800',
  blue: 'bg-sky-100 text-sky-800',
  slate: 'bg-slate-100 text-slate-700',
};
export const Badge = ({ tone = 'slate', children }) => (
  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[tone]}`}>{children}</span>
);

const STATUS_TONE = { CONFIRMED: 'green', COMPLETED: 'blue', CANCELLED: 'red', NO_SHOW: 'amber' };
const STATUS_LABEL = { CONFIRMED: 'Confirmed', COMPLETED: 'Completed', CANCELLED: 'Cancelled', NO_SHOW: 'No-show' };
export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || 'slate'}>{STATUS_LABEL[status] || status}</Badge>;

export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total } = pagination;
  const btn = 'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50';
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-between gap-3">
      <p className="text-sm text-ink-soft">Page {page} of {totalPages} · {total} results</p>
      <div className="flex gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <button type="button" className={btn} disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </nav>
  );
}

export const buttonPrimary = 'rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60';
export const buttonSecondary = 'rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60';
