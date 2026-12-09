import { useState } from 'react';
import { addDaysTo, parseDate, toDateString } from '../utils/format.js';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HEADINGS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/**
 * Month calendar for picking an appointment day.
 * `days` is a Map of 'YYYY-MM-DD' -> { working, freeSlots } that comes from the API; any date that is
 * missing from it (past, beyond the booking window) is disabled. Nothing about the doctor's schedule
 * is decided here.
 */
export default function Calendar({ days, value, onChange, today, lastDay }) {
  const start = parseDate(value || today);
  const [view, setView] = useState({ year: start.getFullYear(), month: start.getMonth() });

  const first = new Date(view.year, view.month, 1);
  const leading = (first.getDay() + 6) % 7; // Monday first
  const count = new Date(view.year, view.month + 1, 0).getDate();
  const cells = [...Array(leading).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];

  const todayDate = parseDate(today);
  const atStart = view.year === todayDate.getFullYear() && view.month === todayDate.getMonth();
  const last = parseDate(lastDay || addDaysTo(today, 60));
  const atEnd = view.year === last.getFullYear() && view.month === last.getMonth();
  const shift = (n) => setView((v) => {
    const d = new Date(v.year, v.month + n, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const nav = 'rounded-md border border-slate-300 px-3 py-1 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className={nav} onClick={() => shift(-1)} disabled={atStart} aria-label="Previous month">‹</button>
        <p className="font-semibold" aria-live="polite">{MONTH_NAMES[view.month]} {view.year}</p>
        <button type="button" className={nav} onClick={() => shift(1)} disabled={atEnd} aria-label="Next month">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-soft">
        {HEADINGS.map((h) => <span key={h} className="py-1">{h}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (day === null) return <span key={`b${i}`} />;
          const str = toDateString(new Date(view.year, view.month, day));
          const info = days.get(str);
          const selected = value === str;
          const full = info && info.working && info.freeSlots === 0;
          const selectable = info && info.working && info.freeSlots > 0;
          let tone = 'text-slate-400';
          if (selected) tone = 'bg-brand text-white';
          else if (selectable) tone = 'bg-amber-50 text-ink hover:bg-amber-100 ring-1 ring-amber-200';
          else if (full) tone = 'bg-slate-100 text-slate-400 line-through';
          const label = `${day} ${MONTH_NAMES[view.month]}${full ? ', fully booked' : info && !info.working ? ', doctor is off' : !info ? ', not available' : ''}`;
          return (
            <button key={str} type="button" disabled={!selectable} onClick={() => onChange(str)}
              aria-label={label} aria-pressed={selected}
              className={`aspect-square rounded-full text-sm font-medium disabled:cursor-not-allowed ${tone}`}>
              {day}
            </button>
          );
        })}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-brand align-middle" />Selected</span>
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-amber-200 align-middle" />Available</span>
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-slate-200 align-middle" />Fully booked / off</span>
      </p>
    </div>
  );
}
