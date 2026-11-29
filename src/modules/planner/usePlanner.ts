import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Category, Goal } from '../../../core/planner';
import type { PlannerData } from '../../ports/PlannerRepository';
import type { PlannerSync } from '../../sync/plannerSync';

const noop = () => () => {};

/** Opens the sync engine once and gives the screens its data plus helpers to change it. */
export function usePlanner(open: () => Promise<PlannerSync>) {
  const [sync, setSync] = useState<PlannerSync | null>(null);
  useEffect(() => { let alive = true; void open().then((s) => { if (alive) setSync(s); }); return () => { alive = false; }; }, [open]);

  const subscribe = useCallback((fn: () => void) => (sync ? sync.subscribe(fn) : noop()), [sync]);
  const snap = useSyncExternalStore(subscribe, () => sync?.current ?? null);

  const commit = useCallback((fn: (d: PlannerData) => PlannerData) => {
    if (sync) sync.commit(fn(sync.current.data));
  }, [sync]);
  const update = useCallback((fn: (goals: Goal[]) => Goal[]) => commit((d) => ({ ...d, goals: fn(d.goals) })), [commit]);
  const updateGoal = useCallback((id: string, fn: (g: Goal) => Goal) =>
    update((gs) => gs.map((g) => (g.id === id ? fn(g) : g))), [update]);
  const updateCategories = useCallback((fn: (cs: Category[]) => Category[]) =>
    commit((d) => ({ ...d, categories: fn(d.categories) })), [commit]);

  return {
    sync,
    goals: snap?.data.goals ?? null,
    categories: snap?.data.categories ?? [],
    status: snap?.status ?? null,
    update, updateGoal, updateCategories,
  };
}
