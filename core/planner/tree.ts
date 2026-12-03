import { addDays } from './dates';
import type { Task } from './types';

/** Ancestors from the top level down to the task itself, or null if not found. */
export function findPath(tasks: readonly Task[], id: string): Task[] | null {
  for (const t of tasks) {
    if (t.id === id) return [t];
    const sub = findPath(t.tasks, id);
    if (sub) return [t, ...sub];
  }
  return null;
}

/** Replace one task anywhere in the tree. Untouched branches keep their identity. */
export function updateTask(tasks: Task[], id: string, fn: (t: Task) => Task): Task[] {
  let changed = false;
  const next = tasks.map((t) => {
    if (t.id === id) { changed = true; return fn(t); }
    const sub = updateTask(t.tasks, id, fn);
    if (sub !== t.tasks) { changed = true; return { ...t, tasks: sub }; }
    return t;
  });
  return changed ? next : tasks;
}

/** Remove a task (and its subtasks) anywhere in the tree. */
export function removeTask(tasks: Task[], id: string): Task[] {
  return tasks
    .filter((t) => t.id !== id)
    .map((t) => {
      const sub = removeTask(t.tasks, id);
      return sub.length === t.tasks.length && sub.every((x, i) => x === t.tasks[i]) ? t : { ...t, tasks: sub };
    });
}

/** Move every unfinished task in a subtree by `delta` days. Finished ones keep their real dates. */
export function shiftTree(tasks: Task[], delta: number): Task[] {
  if (!delta) return tasks;
  return tasks.map((t) =>
    t.done
      ? { ...t, tasks: shiftTree(t.tasks, delta) }
      : { ...t, start: addDays(t.start, delta), end: addDays(t.end, delta), tasks: shiftTree(t.tasks, delta) },
  );
}

/** Everything below these tasks (their subtasks at any depth), not the tasks themselves. */
export function countBelow(tasks: readonly Task[]): { total: number; done: number } {
  return tasks.reduce((acc, t) => {
    const c = countTasks(t.tasks);
    return { total: acc.total + c.total, done: acc.done + c.done };
  }, { total: 0, done: 0 });
}

/** Count of all tasks at every depth. */
export function countTasks(tasks: readonly Task[]): { total: number; done: number } {
  return tasks.reduce(
    (acc, t) => {
      const sub = countTasks(t.tasks);
      return { total: acc.total + 1 + sub.total, done: acc.done + (t.done ? 1 : 0) + sub.done };
    },
    { total: 0, done: 0 },
  );
}
