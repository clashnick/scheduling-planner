import type { Task } from '../planner';
import type { PlannerData } from './rows';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

/**
 * The database needs uuid ids. Early versions used ids like 'work' / 'personal'
 * for the default types; give those real ids and point goals at them.
 * Returns the same object when nothing needed changing.
 */
export function ensureUuids(data: PlannerData, newId: () => string): PlannerData {
  const map = new Map<string, string>();
  const fix = (id: string) => {
    if (isUuid(id)) return id;
    let n = map.get(id);
    if (!n) { n = newId(); map.set(id, n); }
    return n;
  };
  const fixTask = (t: Task): Task => ({ ...t, id: fix(t.id), tasks: t.tasks.map(fixTask) });
  const categories = data.categories.map((c) => ({ ...c, id: fix(c.id) }));
  const goals = data.goals.map((g) => ({
    ...g, id: fix(g.id), categoryId: g.categoryId ? fix(g.categoryId) : g.categoryId, tasks: g.tasks.map(fixTask),
  }));
  return map.size ? { categories, goals } : data;
}
