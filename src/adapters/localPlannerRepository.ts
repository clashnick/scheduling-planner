import { DEFAULT_CATEGORIES, normalizeIcon, type Category, type Goal, type Task } from '../../core/planner';
import type { PlannerData, PlannerRepository } from '../ports/PlannerRepository';

const GOALS = 'planner.goals.v1';
const CATEGORIES = 'planner.categories.v1';

/** Tasks saved before subtasks existed have no `tasks` array. */
function withSubtasks(t: Task): Task {
  return { ...t, tasks: Array.isArray(t.tasks) ? t.tasks.map(withSubtasks) : [] };
}

/** Bring goals saved by older versions up to date. */
function upgradeGoal(raw: Goal & { kind?: string }, categoryIds: Set<string>): Goal {
  const { kind, ...g0 } = raw;
  const g: Goal = { ...g0, tasks: (raw.tasks ?? []).map(withSubtasks) };
  // before types existed: kind 'work' / 'personal' → the matching default type
  if (!g.categoryId || !categoryIds.has(g.categoryId)) g.categoryId = kind === 'work' ? 'work' : 'personal';
  // before `start` existed: earliest task start, else the deadline
  if (!g.start) {
    const first = g.tasks.reduce<string | null>((m, t) => (m === null || t.start < m ? t.start : m), null);
    g.start = first && first < g.deadline ? first : g.deadline;
  }
  return g;
}

/** True when an older version left planner data in localStorage. */
export function hasLocalPlannerData(storage: Storage = window.localStorage): boolean {
  return storage.getItem(GOALS) !== null || storage.getItem(CATEGORIES) !== null;
}

/**
 * Adapter: the original localStorage format (v1). Now only read once, to move
 * old data into the synced store (see browserStateStorage.ts).
 */
export function createLocalPlannerRepository(storage: Storage = window.localStorage): PlannerRepository {
  const read = (key: string): unknown => {
    try { return JSON.parse(storage.getItem(key) ?? 'null'); } catch { return null; }
  };
  return {
    async load(): Promise<PlannerData> {
      const rawCats = read(CATEGORIES);
      let categories: Category[] = Array.isArray(rawCats) && rawCats.length
        ? (rawCats as Category[]).map((c) => ({ ...c, icon: normalizeIcon(c.icon) }))
        : DEFAULT_CATEGORIES;
      const rawGoals = read(GOALS);
      const ids = new Set(categories.map((c) => c.id));
      const goals = Array.isArray(rawGoals) ? (rawGoals as Goal[]).map((g) => upgradeGoal(g, ids)) : [];
      // a goal pointing at a default type that was never saved: make sure the type exists
      for (const d of DEFAULT_CATEGORIES) {
        if (!ids.has(d.id) && goals.some((g) => g.categoryId === d.id)) categories = [...categories, d];
      }
      return { goals, categories };
    },
    async save({ goals, categories }) {
      storage.setItem(GOALS, JSON.stringify(goals));
      storage.setItem(CATEGORIES, JSON.stringify(categories));
    },
  };
}
