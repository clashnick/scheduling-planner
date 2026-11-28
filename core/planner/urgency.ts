import { diffDays, durationDays } from './dates';
import type { Container, ISODate, Task } from './types';

/**
 * done  - finished
 * wait  - has not started yet
 * live  - running, enough time left
 * soon  - running, remaining days < 1/3 of the task's duration  (yellow)
 * late  - end date has passed and it is not done                 (red)
 */
export type TaskState = 'done' | 'wait' | 'live' | 'soon' | 'late';

export function taskState(task: Task, today: ISODate): TaskState {
  if (task.done) return 'done';
  if (task.end < today) return 'late';
  if (task.start > today) return 'wait';
  const remaining = diffDays(task.end, today);
  return remaining < durationDays(task.start, task.end) / 3 ? 'soon' : 'live';
}

export function isGoalComplete(goal: Pick<Container, 'tasks'>): boolean {
  return goal.tasks.length > 0 && goal.tasks.every((t) => t.done);
}

/** Purple: the goal's deadline has passed and it is not complete. */
export function isGoalOverdue(goal: Pick<Container, 'tasks' | 'deadline'>, today: ISODate): boolean {
  return !isGoalComplete(goal) && goal.deadline < today;
}

export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export type GoalStats = {
  total: number;
  done: number;
  percent: number;
  /** Days until the deadline (negative = overdue). */
  daysLeft: number;
  /** Latest task end, or null when there are no tasks. */
  lastEnd: ISODate | null;
  /** How many days the planned tasks run past the deadline (0 = fits). */
  plannedOverrun: number;
  late: number;
  soon: number;
  nextTask: Task | null;
};

export function goalStats(goal: Pick<Container, 'tasks' | 'deadline'>, today: ISODate): GoalStats {
  const tasks = sortTasks(goal.tasks);
  const done = tasks.filter((t) => t.done).length;
  const lastEnd = tasks.reduce<ISODate | null>((m, t) => (m === null || t.end > m ? t.end : m), null);
  const states = tasks.map((t) => taskState(t, today));
  return {
    total: tasks.length,
    done,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    daysLeft: diffDays(goal.deadline, today),
    lastEnd,
    plannedOverrun: lastEnd && lastEnd > goal.deadline ? diffDays(lastEnd, goal.deadline) : 0,
    late: states.filter((s) => s === 'late').length,
    soon: states.filter((s) => s === 'soon').length,
    nextTask: tasks.find((t) => !t.done) ?? null,
  };
}
