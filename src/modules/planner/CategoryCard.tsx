import { categoryStats, formatMoney, type Category, type Goal } from '../../../core/planner';
import { Tile } from './parts';

/** Tiles for a type: no dates, only what's inside it. */
export function CategoryTiles({ goals, today }: { goals: Goal[]; today: string }) {
  const s = categoryStats(goals, today);
  const pct = (c: { done: number; total: number }) => (c.total ? (c.done / c.total) * 100 : undefined);
  return (
    <div className="tiles four">
      <Tile label="Зорилго" value={`${s.goals.done}/${s.goals.total}`} percent={pct(s.goals)}
        note={s.overdueGoals ? `${s.overdueGoals} хэтэрсэн` : undefined} tone={s.overdueGoals ? 'bad' : undefined} />
      <Tile label="Ажил" value={`${s.tasks.done}/${s.tasks.total}`} percent={pct(s.tasks)}
        note={s.lateTasks ? `${s.lateTasks} хоцорсон` : undefined} tone={s.lateTasks ? 'bad' : undefined} />
      <Tile label="Дэд ажил" value={`${s.subtasks.done}/${s.subtasks.total}`} percent={pct(s.subtasks)} />
      <Tile label="Төсөв" value={formatMoney(s.budget.planned)} percent={s.budget.cap ? (s.budget.planned / s.budget.cap) * 100 : undefined}
        note={s.budget.cap ? `/ ${formatMoney(s.budget.cap)} ₮` : '₮'} tone={s.budget.over ? 'bad' : undefined} />
    </div>
  );
}

export const catColor = (c: Category) => ({ '--c': `var(--g${c.color % 6})` }) as React.CSSProperties;
