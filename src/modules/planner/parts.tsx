import { budgetRollup, formatMoney, taskState, type Container, type Goal, type GoalStats, type Task } from '../../../core/planner';
import { days } from './text';

export function DeadlineChip({ stats, complete }: { stats: GoalStats; complete: boolean }) {
  if (complete) return <span className="chip ok">Биелсэн</span>;
  if (stats.daysLeft < 0) return <span className="chip over">Зорилгын хугацаа {days(-stats.daysLeft)} хэтэрсэн</span>;
  if (stats.daysLeft === 0) return <span className="chip warn">Өнөөдөр дуусна</span>;
  return <span className={stats.daysLeft <= 7 ? 'chip warn' : 'chip'}>{days(stats.daysLeft)} үлдсэн</span>;
}

export function TaskStatusChip({ task, today }: { task: Task; today: string }) {
  switch (taskState(task, today)) {
    case 'done': return <span className="chip ok">Дууссан</span>;
    case 'late': return <span className="chip late">Хугацаа хэтэрсэн</span>;
    case 'soon': return <span className="chip soon">Хугацаа дөхсөн</span>;
    case 'live': return <span className="chip live">Хийгдэж байна</span>;
    default: return <span className="chip">Хүлээгдэж буй</span>;
  }
}

export function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="bar-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div className="bar-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function BudgetBar({ goal, label = 'Төсөв (ажлуудын нийлбэр / нийт)' }: { goal: Pick<Container, 'tasks' | 'budget'>; label?: string }) {
  const b = budgetRollup(goal);
  return (
    <div className={b.over ? 'budget over' : 'budget'}>
      <div className="b-top">
        <span>{label}</span>
        <b>{formatMoney(b.planned)} / {b.cap ? formatMoney(b.cap) : '—'} ₮</b>
      </div>
      {b.cap ? <ProgressBar percent={b.percent} /> : <div className="subtle">Нийт төсөв тавиагүй байна</div>}
      {b.over && <div className="subtle" style={{ color: 'var(--bad)' }}>Ажлуудын төсөв нийт төсвөөс {formatMoney(b.overBy)} ₮-өөр хэтэрсэн</div>}
    </div>
  );
}

export const goalColor = (g: Goal) => ({ '--c': `var(--g${g.color % 6})` }) as React.CSSProperties;

export type CountRow = { label: string; done: number; total: number; alert?: string | undefined };

/**
 * One box with the counts of every level below a card, e.g. a type: Зорилго · Ажил · Дэд ажил.
 * Each row: name, done/total and a thin bar. `note` shows when everything is empty.
 */
export function CountTile({ rows, note }: { rows: CountRow[]; note?: React.ReactNode | undefined }) {
  const empty = rows.every((r) => r.total === 0);
  return (
    <div className={rows.some((r) => r.alert) ? 'tile counts bad' : 'tile counts'}>
      {rows.map((r) => (
        <div className="count-row" key={r.label}>
          <small>{r.label}</small>
          <b>{r.total ? `${r.done}/${r.total}` : '—'}</b>
          {r.total > 0 && <span className="tile-bar"><i style={{ width: `${(r.done / r.total) * 100}%` }} /></span>}
          {r.alert && <span className="tile-note">{r.alert}</span>}
        </div>
      ))}
      {empty && note && <span className="tile-note">{note}</span>}
    </div>
  );
}

/** Small labelled number box used on every card: label on top, big value, optional note or bar. */
export function Tile({ label, value, note, percent, tone }: {
  label: string; value: React.ReactNode; note?: React.ReactNode | undefined; percent?: number | undefined; tone?: 'bad' | 'warn' | undefined;
}) {
  return (
    <div className={tone ? `tile ${tone}` : 'tile'}>
      <small>{label}</small>
      <b>{value}</b>
      {percent !== undefined && <span className="tile-bar"><i style={{ width: `${Math.min(100, percent)}%` }} /></span>}
      {note && <span className="tile-note">{note}</span>}
    </div>
  );
}
