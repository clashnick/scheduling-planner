import type { Goal, Task } from './types';

export function task(p: Partial<Task> & Pick<Task, 'id' | 'start' | 'end'>): Task {
  return { name: p.id, detail: '', createdOn: p.start, done: false, doneOn: null, budget: 0, history: [], notes: [], tasks: [], ...p };
}

export function goal(p: Partial<Goal> & Pick<Goal, 'tasks'>): Goal {
  return { id: 'g1', name: 'Goal', categoryId: 'personal', start: '2026-03-01', deadline: '2026-03-31', color: 0, budget: 0, extensions: [], notes: [], ...p };
}
