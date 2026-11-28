import { useMemo, useState } from 'react';
import { addDays, diffDays, rangeFraction } from '../../../core/planner';
import { rangeColor } from '../planner/RangePicker';
import { WEEKDAYS, fmtDate } from '../planner/text';
import type { CalendarData, CalendarItem } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
const dow = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

type Seg = { item: CalendarItem; col: number; span: number; lane: number; cl: boolean; cr: boolean };

function weekSegments(items: CalendarItem[], weekStart: string): Seg[] {
  const weekEnd = addDays(weekStart, 6);
  const segs = items
    .filter((it) => it.end >= weekStart && it.start <= weekEnd)
    .map((it) => {
      const a = it.start > weekStart ? it.start : weekStart;
      const b = it.end < weekEnd ? it.end : weekEnd;
      return { item: it, col: diffDays(a, weekStart) + 1, span: diffDays(b, a) + 1, lane: 0, cl: it.start < weekStart, cr: it.end > weekEnd };
    })
    // goal spans get the top lanes, tasks go underneath
    .sort((x, y) => (x.item.kind === y.item.kind ? 0 : x.item.kind === 'span' ? -1 : 1) || x.col - y.col || y.span - x.span);
  const lanes: number[] = [];
  for (const s of segs) {
    let l = 0;
    while (lanes[l] !== undefined && lanes[l]! >= s.col) l++;
    lanes[l] = s.col + s.span - 1;
    s.lane = l;
  }
  return segs;
}

export type CalendarGroup = { id: string; name: string; color: string; typeId: string };
export type CalendarType = { id: string; name: string; icon: React.ReactNode; color: string };

const TYPE_KEY = 'ui.calendarType';

/**
 * Month calendar. Two filters: first pick a type (Бүгд / Ажил / …), then switch
 * individual goals of that type on or off. The type choice is remembered.
 */
export function CalendarPage({ data, groups, types, today }: { data: CalendarData; groups: CalendarGroup[]; types: CalendarType[]; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [type, setTypeState] = useState<string>(() => {
    const saved = localStorage.getItem(TYPE_KEY);
    return saved && types.some((t) => t.id === saved) ? saved : 'all';
  });
  const setType = (t: string) => { localStorage.setItem(TYPE_KEY, t); setTypeState(t); };
  const typeOf = useMemo(() => new Map(groups.map((g) => [g.id, g.typeId])), [groups]);
  const inType = (groupId: string) => type === 'all' || typeOf.get(groupId) === type;
  const shownGroups = groups.filter((g) => inType(g.id));
  const items = useMemo(() => data.items.filter((i) => inType(i.groupId) && !hidden[i.groupId]), [data, hidden, type, typeOf]);
  const markers = data.markers.filter((m) => inType(m.groupId) && !hidden[m.groupId]);

  const first = `${month}-01`;
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = `${month}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
  const weeks: string[] = [];
  for (let w = addDays(first, -dow(first)); w <= last; w = addDays(w, 7)) weeks.push(w);
  const monthItems = items.filter((i) => i.kind === 'task').filter((i) => i.end >= first && i.start <= last).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const warnCls = { none: '', soon: ' s-soon', late: ' s-late', over: ' s-over' };

  return (
    <>
      <div className="cal-bar">
        <div className="row">
          <button className="btn small" aria-label="Өмнөх сар" onClick={() => setMonth(shiftMonth(month, -1))}>←</button>
          <h2>{y} оны {m}-р сар</h2>
          <button className="btn small" aria-label="Дараагийн сар" onClick={() => setMonth(shiftMonth(month, 1))}>→</button>
        </div>
        {month !== today.slice(0, 7) && (
          <button className="btn small" onClick={() => setMonth(today.slice(0, 7))} title="Одоогийн сар руу буцах">Энэ сар</button>
        )}
      </div>
      {types.length > 0 && (
        <div className="kind-tabs cal-types" role="tablist" aria-label="Төрөл">
          <button role="tab" aria-selected={type === 'all'} onClick={() => setType('all')}>Бүгд<em>{groups.length}</em></button>
          {types.map((t) => (
            <button key={t.id} role="tab" aria-selected={type === t.id} onClick={() => setType(t.id)} style={{ '--c': t.color } as React.CSSProperties}>
              {t.icon}{t.name}<em>{groups.filter((g) => g.typeId === t.id).length}</em>
            </button>
          ))}
        </div>
      )}
      {shownGroups.length > 0 && (
        <div className="filters">
          {shownGroups.map((g) => (
            <button key={g.id} className="filter" aria-pressed={!hidden[g.id]} style={{ '--c': g.color } as React.CSSProperties}
              onClick={() => setHidden((h) => ({ ...h, [g.id]: !h[g.id] }))}><span className="dot" />{g.name}</button>
          ))}
          <span className="legend"><span className="legend-span" />зорилгын эхлэл → дуусах</span>
        </div>
      )}
      <div className="cal">
        <div className="cal-head">{WEEKDAYS.map((w) => <div key={w}>{w}</div>)}</div>
        {weeks.map((ws) => (
          <div className="week" key={ws}>
            <div className="cols">{WEEKDAYS.map((w) => <i key={w} />)}</div>
            <div className="wk">
              {WEEKDAYS.map((_, i) => {
                const day = addDays(ws, i);
                const cls = ['dn', day.slice(0, 7) !== month && 'out', day === today && 'today'].filter(Boolean).join(' ');
                return (
                  <div key={day} className={cls} style={{ gridColumn: i + 1, gridRow: 1 }}>
                    <b>{Number(day.slice(8))}</b>
                    <span className="dls">{markers.filter((mk) => mk.date === day).map((mk) => (
                      <span key={mk.groupId} className="dl" title={mk.title} style={{ '--c': mk.color } as React.CSSProperties} />
                    ))}</span>
                  </div>
                );
              })}
              {weekSegments(items, ws).map((s) => {
                const a = addDays(ws, s.col - 1);
                const b = addDays(ws, s.col + s.span - 2);
                const style = { gridColumn: `${s.col} / span ${s.span}`, gridRow: s.lane + 2, '--c': s.item.color } as React.CSSProperties;
                if (s.item.kind === 'span') {
                  style.background = `linear-gradient(90deg, ${rangeColor(rangeFraction(s.item.start, s.item.end, a))}, ${rangeColor(rangeFraction(s.item.start, s.item.end, b))})`;
                }
                const cls = `evt${s.item.kind === 'span' ? ' span' : ''}${s.cl ? ' cl' : ''}${s.cr ? ' cr' : ''}${s.item.done ? ' done' : ''}${warnCls[s.item.warn]}`;
                return (
                  <a key={s.item.id} href={s.item.href} className={cls} style={style}
                    title={`${s.item.kind === 'span' ? 'Зорилго' : s.item.groupName} · ${s.item.title} (${fmtDate(s.item.start, today)}–${fmtDate(s.item.end, today)})`}>
                    {s.item.kind === 'span' && !s.cl ? '◆ ' : ''}{s.item.title}
                  </a>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {!shownGroups.length ? (
        <div className="empty" style={{ marginTop: 18 }}><b>Календарь хоосон байна</b>Зорилго, ажил нэмэхэд энд хугацаатай нь харагдана.</div>
      ) : monthItems.length > 0 && (
        <div className="agenda"><h2>Энэ сарын ажлууд</h2>
          {monthItems.map((it) => (
            <a key={it.id} href={it.href} className={it.done ? 'ag done' : 'ag'} style={{ '--c': it.color } as React.CSSProperties}>
              <span className="dot" /><span className="t">{it.title}<small>{it.groupName}</small></span>
              <span className="d">{fmtDate(it.start, today)} → {fmtDate(it.end, today)}</span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
