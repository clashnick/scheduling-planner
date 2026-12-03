import { categoryStats, formatMoney, type Category, type Goal } from '../../../core/planner';
import { CountTile, Tile } from './parts';

/** Tiles for a type: one box with every level below it (Зорилго · Ажил · Дэд ажил), and the budget. */
export function CategoryTiles({ goals, today }: { goals: Goal[]; today: string }) {
  const s = categoryStats(goals, today);
  return (
    <div className="tiles four">
      <CountTile note="зорилго алга" rows={[
        { ...s.goals, label: 'Зорилго', alert: s.overdueGoals ? `${s.overdueGoals} хэтэрсэн` : undefined },
        { ...s.tasks, label: 'Ажил', alert: s.lateTasks ? `${s.lateTasks} хоцорсон` : undefined },
        { ...s.subtasks, label: 'Дэд ажил' },
      ]} />
      <Tile label="Төсөв" value={`${formatMoney(s.budget.planned)} ₮`} percent={s.budget.cap ? (s.budget.planned / s.budget.cap) * 100 : undefined}
        note={s.budget.cap ? `/ ${formatMoney(s.budget.cap)} ₮` : undefined} tone={s.budget.over ? 'bad' : undefined} />
    </div>
  );
}

export const catColor = (c: Category) => ({ '--c': `var(--g${c.color % 6})` }) as React.CSSProperties;
