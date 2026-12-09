import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import client from '../api/client.js';
import useApi from '../hooks/useApi.js';
import { formatMoney, formatSlot } from '../utils/format.js';
import { Avatar, Badge, CardSkeletons, EmptyState, ErrorState, PageHeader, Pagination, Stars, buttonPrimary, buttonSecondary } from '../components/ui.jsx';

const SORT_LABELS = { rating: 'Top rated', fee_asc: 'Fees: low to high', fee_desc: 'Fees: high to low', experience: 'Most experienced' };
const FILTER_KEYS = ['minRating', 'minExperience', 'minFee', 'maxFee', 'availability'];

export default function DoctorList() {
  // The filters live in the URL, so the back button and shared links keep the same results.
  const [params, setParams] = useSearchParams();
  const current = Object.fromEntries(params);
  const [text, setText] = useState(current.q || '');
  const [showFilters, setShowFilters] = useState(FILTER_KEYS.some((k) => current[k]));
  const [draft, setDraft] = useState(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, current[k] || ''])));

  useEffect(() => { setText(params.get('q') || ''); }, [params]);

  const update = (patch, { keepPage = false } = {}) => {
    const next = { ...current, ...patch };
    if (!keepPage) delete next.page;
    for (const k of Object.keys(next)) if (next[k] === '' || next[k] === undefined) delete next[k];
    setParams(next);
  };

  const specs = useApi(() => client.get('/doctors/specializations'), []);
  const list = useApi(() => client.get('/doctors', { params: current }), [params.toString()]);

  const applyFilters = (e) => { e.preventDefault(); update(draft); };
  const clearAll = () => {
    setDraft(Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])));
    setText('');
    setParams({});
  };
  const hasAnyFilter = params.toString() !== '';

  const field = 'block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';

  return (
    <div>
      <PageHeader title="Find a doctor" subtitle="Search by name, specialization or symptom, then book a live slot." />

      <form onSubmit={(e) => { e.preventDefault(); update({ q: text.trim() }); }} role="search" className="flex flex-wrap gap-2">
        <label htmlFor="doctor-search" className="sr-only">Search doctors</label>
        <input id="doctor-search" type="search" value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Search by name, specialization or symptom (e.g. fever)" maxLength={100}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5" />
        <button type="submit" className={buttonPrimary}>Search</button>
        <button type="button" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} className={buttonSecondary}>Filters</button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Specialization">
        <Chip active={!current.specialization} onClick={() => update({ specialization: '' })}>All</Chip>
        {(specs.data?.data || []).map((s) => (
          <Chip key={s.name} active={current.specialization === s.name} onClick={() => update({ specialization: s.name })}>{s.name}</Chip>
        ))}
      </div>

      {showFilters && (
        <form onSubmit={applyFilters} className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="f-rating" className="mb-1 block text-sm font-medium">Rating</label>
            <select id="f-rating" className={field} value={draft.minRating} onChange={(e) => setDraft({ ...draft, minRating: e.target.value })}>
              <option value="">Any</option><option value="4">4.0 and above</option><option value="4.5">4.5 and above</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-exp" className="mb-1 block text-sm font-medium">Experience</label>
            <select id="f-exp" className={field} value={draft.minExperience} onChange={(e) => setDraft({ ...draft, minExperience: e.target.value })}>
              <option value="">Any</option><option value="5">5+ years</option><option value="10">10+ years</option><option value="15">15+ years</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-min" className="mb-1 block text-sm font-medium">Fee from (₹)</label>
            <input id="f-min" type="number" min="0" inputMode="numeric" className={field} value={draft.minFee} onChange={(e) => setDraft({ ...draft, minFee: e.target.value })} />
          </div>
          <div>
            <label htmlFor="f-max" className="mb-1 block text-sm font-medium">Fee up to (₹)</label>
            <input id="f-max" type="number" min="0" inputMode="numeric" className={field} value={draft.maxFee} onChange={(e) => setDraft({ ...draft, maxFee: e.target.value })} />
          </div>
          <div>
            <label htmlFor="f-avail" className="mb-1 block text-sm font-medium">Available</label>
            <select id="f-avail" className={field} value={draft.availability} onChange={(e) => setDraft({ ...draft, availability: e.target.value })}>
              <option value="">Any day</option><option value="today">Today</option><option value="tomorrow">Tomorrow</option>
            </select>
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
            <button type="submit" className={buttonPrimary}>Apply filters</button>
            <button type="button" onClick={clearAll} className={buttonSecondary}>Clear all</button>
          </div>
        </form>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft" aria-live="polite">
          {list.data ? `${list.data.pagination.total} doctor${list.data.pagination.total === 1 ? '' : 's'} found` : ' '}
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="text-sm text-ink-soft">Sort by</label>
          <select id="sort" value={current.sort || 'rating'} onChange={(e) => update({ sort: e.target.value })}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm">
            {Object.entries(SORT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      <div className="mt-4">
        {list.loading && <CardSkeletons />}
        {!list.loading && list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {!list.loading && !list.error && list.data.data.length === 0 && (
          <EmptyState title="No doctors found"
            message="Try a different name, symptom or fewer filters."
            action={hasAnyFilter && <button type="button" onClick={clearAll} className={buttonSecondary}>Clear search and filters</button>} />
        )}
        {!list.loading && !list.error && list.data.data.length > 0 && (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.data.data.map((d) => <DoctorCard key={d.id} doctor={d} />)}
            </ul>
            <Pagination pagination={list.data.pagination} onPage={(page) => update({ page: String(page) }, { keepPage: true })} />
          </>
        )}
      </div>
    </div>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-full border px-4 py-1.5 text-sm font-medium ${active ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:bg-slate-100'}`}>
      {children}
    </button>
  );
}

function DoctorCard({ doctor: d }) {
  return (
    <li className="flex flex-col rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-start gap-3">
        <Avatar name={d.name} />
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{d.name}</h2>
          <p className="text-sm font-medium text-brand">{d.specialization}</p>
          <p className="text-sm text-ink-soft">{d.experienceYears} yrs exp</p>
        </div>
      </div>
      <div className="mt-3"><Stars rating={d.rating} count={d.reviewCount} /></div>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between"><dt className="text-ink-soft">Consultation</dt><dd className="font-medium">{formatMoney(d.consultationFee)}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-ink-soft">Next slot</dt>
          <dd>{d.nextAvailable ? <Badge tone="green">{formatSlot(d.nextAvailable)}</Badge> : <Badge tone="amber">None in 2 weeks</Badge>}</dd></div>
      </dl>
      <div className="mt-auto flex gap-2 pt-4">
        <Link to={`/patient/doctors/${d.id}/book`} className={`${buttonPrimary} flex-1 text-center`}>Book now</Link>
        <Link to={`/patient/doctors/${d.id}`} className={`${buttonSecondary} flex-1 text-center`}>View profile</Link>
      </div>
    </li>
  );
}
