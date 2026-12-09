import { WEEKDAY_NAME, WEEKDAY_ORDER } from '../utils/format.js';

const input = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';

/**
 * Weekly clinic hours: for each day any number of "from – to" ranges (none = day off), and the slot length.
 * value = { slotMinutes, weekly: { mon: [["10:00","13:00"]], ... } }
 */
export default function TimingsEditor({ value, onChange, error }) {
  const weekly = value.weekly || {};
  const setDay = (day, ranges) => onChange({ ...value, weekly: { ...weekly, [day]: ranges } });
  const setRange = (day, i, pos, v) => setDay(day, (weekly[day] || []).map((r, idx) => (idx === i ? (pos === 0 ? [v, r[1]] : [r[0], v]) : r)));

  return (
    <fieldset className="rounded-lg border border-slate-200 p-4">
      <legend className="px-1 font-semibold">Clinic timings</legend>
      <div className="mb-3 flex items-center gap-2">
        <label htmlFor="slot-minutes" className="text-sm font-medium">Appointment length</label>
        <select id="slot-minutes" className={input} value={value.slotMinutes} onChange={(e) => onChange({ ...value, slotMinutes: Number(e.target.value) })}>
          {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
        </select>
      </div>
      <ul className="space-y-2">
        {WEEKDAY_ORDER.map((day) => {
          const ranges = weekly[day] || [];
          return (
            <li key={day} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
              <span className="w-24 text-sm font-medium">{WEEKDAY_NAME[day]}</span>
              {ranges.length === 0 && <span className="text-sm text-ink-soft">Off</span>}
              {ranges.map((r, i) => (
                <span key={i} className="flex items-center gap-1">
                  <label className="sr-only" htmlFor={`${day}-from-${i}`}>{WEEKDAY_NAME[day]} from</label>
                  <input id={`${day}-from-${i}`} type="time" className={input} value={r[0]} onChange={(e) => setRange(day, i, 0, e.target.value)} />
                  <span aria-hidden="true">–</span>
                  <label className="sr-only" htmlFor={`${day}-to-${i}`}>{WEEKDAY_NAME[day]} to</label>
                  <input id={`${day}-to-${i}`} type="time" className={input} value={r[1]} onChange={(e) => setRange(day, i, 1, e.target.value)} />
                  <button type="button" onClick={() => setDay(day, ranges.filter((_, idx) => idx !== i))} aria-label={`Remove ${WEEKDAY_NAME[day]} range ${i + 1}`} className="px-1 text-red-700">×</button>
                </span>
              ))}
              {ranges.length < 4 && <button type="button" onClick={() => setDay(day, [...ranges, ['10:00', '13:00']])} className="text-sm font-medium text-brand hover:underline">+ Add hours</button>}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </fieldset>
  );
}
