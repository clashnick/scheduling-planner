import type { Goal, Task } from '../../core/planner';
import type { PlannerRepository } from '../ports/PlannerRepository';

const KEY = 'planner.goals.v1';

/** Tasks saved before subtasks existed have no `tasks` array. */
function withSubtasks(t: Task): Task {
  return { ...t, tasks: Array.isArray(t.tasks) ? t.tasks.map(withSubtasks) : [] };
}

/** Goals saved before `start` existed: use the earliest task start, else the deadline. */
function withStart(raw: Goal): Goal {
  const g = { ...raw, tasks: raw.tasks.map(withSubtasks) };
  if (g.start) return g;
  const first = g.tasks.reduce<string | null>((m, t) => (m === null || t.start < m ? t.start : m), null);
  return { ...g, start: first && first < g.deadline ? first : g.deadline };
}

/** Adapter: keeps goals in this browser only. Replaced by a Supabase adapter in step B. */
export function createLocalPlannerRepository(storage: Storage = window.localStorage): PlannerRepository {
  return {
    async load() {
      try {
        const raw = storage.getItem(KEY);
        const data: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(data) ? (data as Goal[]).map(withStart) : [];
      } catch {
        return [];
      }
    },
    async save(goals) {
      storage.setItem(KEY, JSON.stringify(goals));
    },
  };
}
