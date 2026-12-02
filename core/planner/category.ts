import { budgetRollup } from './budget';
import { countTasks } from './tree';
import type { Category, Goal, ISODate } from './types';
import { isGoalComplete, isGoalOverdue, taskState } from './urgency';

/** Icon names; the app draws each as a line icon. */
export const CATEGORY_ICONS = ['briefcase', 'home', 'laptop', 'study', 'fitness', 'money', 'travel', 'heart', 'art', 'book', 'tools', 'star'] as const;

/** Earlier versions stored emoji; map them to the icon names. */
const FROM_EMOJI: Record<string, string> = {
  '💼': 'briefcase', '🏠': 'home', '💻': 'laptop', '🎓': 'study', '💪': 'fitness', '💰': 'money',
  '✈️': 'travel', '❤️': 'heart', '🎨': 'art', '📚': 'book', '🛠️': 'tools', '⭐': 'star',
};
export function normalizeIcon(icon: string): string {
  const name = FROM_EMOJI[icon] ?? icon;
  return (CATEGORY_ICONS as readonly string[]).includes(name) ? name : 'star';
}

/** The two types every new install starts with. Old goals with kind 'work'/'personal' map onto these ids. */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'work', name: 'Ажил', icon: 'briefcase', color: 3, notes: [] },
  { id: 'personal', name: 'Хувийн', icon: 'home', color: 0, notes: [] },
];

type Count = { done: number; total: number };

export type CategoryStats = {
  goals: Count;
  /** Top-level tasks of its goals. */
  tasks: Count;
  /** Everything below top-level tasks, at any depth. */
  subtasks: Count;
  /** Sum of task budgets / sum of goal budgets. */
  budget: { planned: number; cap: number; over: boolean };
  overdueGoals: number;
  lateTasks: number;
};

/** Roll-up for a type card. No dates: a type is just a group of goals. */
export function categoryStats(goals: readonly Goal[], today: ISODate): CategoryStats {
  const tasks = goals.flatMap((g) => g.tasks);
  const sub = tasks.reduce((acc, t) => {
    const c = countTasks(t.tasks);
    return { done: acc.done + c.done, total: acc.total + c.total };
  }, { done: 0, total: 0 });
  const planned = goals.reduce((s, g) => s + budgetRollup(g).planned, 0);
  const cap = goals.reduce((s, g) => s + g.budget, 0);
  return {
    goals: { done: goals.filter(isGoalComplete).length, total: goals.length },
    tasks: { done: tasks.filter((t) => t.done).length, total: tasks.length },
    subtasks: sub,
    budget: { planned, cap, over: cap > 0 && planned > cap },
    overdueGoals: goals.filter((g) => isGoalOverdue(g, today)).length,
    lateTasks: tasks.filter((t) => taskState(t, today) === 'late').length,
  };
}

export type CategoryError = 'name_required' | 'has_goals';

/** A type can only be deleted once it is empty, so one tap never wipes a pile of goals. */
export function canDeleteCategory(goals: readonly Goal[], categoryId: string): { ok: true } | { ok: false; error: CategoryError; count: number } {
  const count = goals.filter((g) => g.categoryId === categoryId).length;
  return count ? { ok: false, error: 'has_goals', count } : { ok: true };
}
