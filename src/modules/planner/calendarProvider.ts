import { isGoalComplete, isGoalOverdue, taskState, type Goal } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import type { CalendarData } from '../calendar/types';

/** Planner → Calendar: every goal becomes a start→deadline bar, every task a bar, every deadline a marker. */
export function plannerCalendarData(goals: Goal[], today: string): CalendarData {
  const spans = goals.map((g) => ({
    id: `goal-${g.id}`, kind: 'span', title: g.name, groupId: g.id, groupName: g.name, color: `var(--g${g.color % 6})`,
    start: g.start, end: g.deadline, done: isGoalComplete(g), warn: isGoalOverdue(g, today) ? 'over' : 'none',
    href: href.goal(g.id),
  } as const));
  const tasks = goals.flatMap((g) => {
    const over = isGoalOverdue(g, today);
    return g.tasks.map((t) => {
      const st = taskState(t, today);
      return {
        id: t.id, kind: 'task', title: t.name, groupId: g.id, groupName: g.name, color: `var(--g${g.color % 6})`,
        start: t.start, end: t.end, done: t.done,
        warn: t.done ? 'none' : over ? 'over' : st === 'late' ? 'late' : st === 'soon' ? 'soon' : 'none',
        href: href.task(g.id, t.id),
      } as const;
    });
  });
  const items = [...spans, ...tasks];
  const markers = goals.map((g) => ({ date: g.deadline, title: `${g.name}: дуусах хугацаа`, groupId: g.id, color: `var(--g${g.color % 6})` }));
  return { items, markers };
}
