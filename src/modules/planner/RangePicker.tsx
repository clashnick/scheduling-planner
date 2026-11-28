import { useState } from 'react';
import { addDays, durationDays, rangeFraction } from '../../../core/planner';
import { days, fmtDate, WEEKDAYS } from './text';

export type RangeMode = 'today' | 'range';
export type RangeValue = { mode: RangeMode; start: string | null; end: string | null };

/** Colour for a point 0..1 along the range: green at the start, orange at the end. */
export const rangeColor = (t: number) => `color-mix(in oklab, var(--rs), var(--re) ${Math.round(t * 100)}%)`;

const pad = (n: number) => String(n).padStart(2, '0');
const dow = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/**
 * Two ways to set dates:
 *  - Өнөөдрөөр:   starts today, tap only the end day
 *  - Хугацаагаар: tap a start day, then an end day
 * The selected days are painted as one band fading from green (start) to orange (end).
 */
export function RangePicker({ value, onChange, today }: { value: RangeValue; onChange: (v: RangeValue) => void; today: string }) {
  const [month, setMonth] = useState((value.start ?? today).slice(0, 7));
  const { mode, start, end } = value;

  const setMode = (m: RangeMode) => {
    if (m === mode) return;
    if (m === 'today') onChange({ mode: m, start: today, end: end && end >= today ? end : null });
    else onChange({ mode: m, start, end });
  };

  const pick = (day: string) => {
    if (mode === 'today') return onChange({ mode, start: today, end: day });
    if (!start || end || day < start) return onChange({ mode, start: day, end: null });
    onChange({ mode, start, end: day });
  };

  const first = `${month}-01`;
  const [y, m] = month.split('-').map(Number) as [number, number];
  const cells: string[] = [];
  for (let d = addDays(first, -dow(first)); cells.length < 42; d = addDays(d, 1)) cells.push(d);
  while (cells.length > 35 && cells.slice(-7).every((d) => d.slice(0, 7) !== month)) cells.splice(-7);

  const hint = mode === 'today'
    ? (end ? null : 'Дуусах өдрөө сонгоно уу')
    : !start ? 'Эхлэх өдрөө сонгоно уу' : !end ? 'Одоо дуусах өдрөө сонгоно уу' : null;

  return (
    <div className="rp">
      <div className="seg" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'today'} onClick={() => setMode('today')}>Өнөөдрөөр</button>
        <button type="button" role="tab" aria-selected={mode === 'range'} onClick={() => setMode('range')}>Хугацаагаар</button>
      </div>

      <div className="rp-head">
        <button type="button" className="icon-btn" aria-label="Өмнөх сар" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <b>{y} оны {m}-р сар</b>
        <button type="button" className="icon-btn" aria-label="Дараагийн сар" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="rp-grid">
        {WEEKDAYS.map((w) => <span key={w} className="rp-wd">{w}</span>)}
        {cells.map((d, i) => {
          const inRange = !!start && !!end && d >= start && d <= end;
          const isStart = d === start;
          const isEnd = d === end;
          const disabled = mode === 'today' && d < today;
          const t = start && end ? rangeFraction(start, end, d) : 0;
          const col = i % 7;
          const cls = ['rp-day', d.slice(0, 7) !== month && 'out', d === today && 'today',
            inRange && 'in', isStart && 's', (isEnd || (isStart && !end)) && 'e', col === 0 && 'c0', col === 6 && 'c6'].filter(Boolean).join(' ');
          const bg = inRange ? rangeColor(t) : isStart ? 'var(--rs)' : undefined;
          return (
            <button key={d} type="button" className={cls} disabled={disabled} onClick={() => pick(d)}
              style={bg ? { background: bg } : undefined} aria-pressed={isStart || isEnd}>
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>

      <div className="rp-foot">
        {hint ? <span className="subtle">{hint}</span> : start && end && (
          <span className="rp-sum">
            <span className="pin" style={{ background: 'var(--rs)' }} />{fmtDate(start, today)}
            <span className="rp-line" />
            <span className="pin" style={{ background: 'var(--re)' }} />{fmtDate(end, today)}
            <b>· {days(durationDays(start, end))}</b>
          </span>
        )}
      </div>
    </div>
  );
}
