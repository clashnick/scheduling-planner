import {
  categoryStats, countTasks, isGoalComplete, sortTasks, taskState,
  type Category, type Goal, type Task, type TaskState,
} from '../../../core/planner';
import { href } from '../../app/useHashRoute';

/**
 * One box in the card tree / diagram, whatever level it is:
 * the whole app (Бүгд), a type, a goal, or a task at any depth.
 */
export type TNode = {
  id: string;
  level: 'all' | 'category' | 'goal' | 'task';
  label: string;
  icon?: string;
  href: string;
  color: string;
  start?: string;
  end?: string;
  done: boolean;
  state?: TaskState;
  /** "1/3" style counter of what's inside. */
  count?: { done: number; total: number };
  /** Notes written on this goal / task itself. */
  notes?: number;
  /** Set on task nodes so a checkbox can toggle them. */
  goalId?: string;
  children: TNode[];
};

const tint = (slot: number) => `var(--g${slot % 6})`;

export function taskNode(goal: Goal, t: Task, today: string): TNode {
  const c = countTasks(t.tasks);
  return {
    id: t.id, level: 'task', label: t.name, href: href.taskScreen(goal.id, t.id), color: tint(goal.color),
    start: t.start, end: t.end, done: t.done, state: taskState(t, today), goalId: goal.id,
    ...(c.total ? { count: c } : {}), ...(t.notes.length ? { notes: t.notes.length } : {}),
    children: sortTasks(t.tasks).map((s) => taskNode(goal, s, today)),
  };
}

export function goalNode(goal: Goal, today: string): TNode {
  const c = countTasks(goal.tasks);
  return {
    id: goal.id, level: 'goal', label: goal.name, href: href.goal(goal.id), color: tint(goal.color),
    start: goal.start, end: goal.deadline, done: isGoalComplete(goal), count: c,
    ...(goal.notes.length ? { notes: goal.notes.length } : {}),
    children: sortTasks(goal.tasks).map((t) => taskNode(goal, t, today)),
  };
}

export function categoryNode(cat: Category, goals: Goal[], today: string): TNode {
  const mine = goals.filter((g) => g.categoryId === cat.id);
  const s = categoryStats(mine, today);
  return {
    id: cat.id, level: 'category', label: cat.name, icon: cat.icon, href: href.category(cat.id), color: tint(cat.color),
    done: s.goals.total > 0 && s.goals.done === s.goals.total, count: s.goals,
    children: [...mine].sort((a, b) => a.deadline.localeCompare(b.deadline)).map((g) => goalNode(g, today)),
  };
}

export function allNode(cats: Category[], goals: Goal[], today: string): TNode {
  return {
    id: 'all', level: 'all', label: 'Бүгд', href: href.home, color: 'var(--accent)', done: false,
    count: { done: goals.filter(isGoalComplete).length, total: goals.length },
    children: cats.map((c) => categoryNode(c, goals, today)),
  };
}
