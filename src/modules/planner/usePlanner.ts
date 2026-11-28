import { useCallback, useEffect, useRef, useState } from 'react';
import type { Category, Goal } from '../../../core/planner';
import type { PlannerData, PlannerRepository } from '../../ports/PlannerRepository';

export type SaveState = 'loading' | 'saved' | 'saving' | 'error';

/** Holds goals and types in memory and writes every change through the repository port. */
export function usePlanner(repo: PlannerRepository) {
  const [data, setData] = useState<PlannerData | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('loading');
  const latest = useRef<PlannerData>({ goals: [], categories: [] });

  useEffect(() => {
    let alive = true;
    repo.load().then((d) => {
      if (!alive) return;
      latest.current = d;
      setData(d);
      setSaveState('saved');
    });
    return () => { alive = false; };
  }, [repo]);

  const commit = useCallback((next: PlannerData) => {
    latest.current = next;
    setData(next);
    setSaveState('saving');
    repo.save(next).then(() => setSaveState('saved'), () => setSaveState('error'));
  }, [repo]);

  const update = useCallback((fn: (goals: Goal[]) => Goal[]) =>
    commit({ ...latest.current, goals: fn(latest.current.goals) }), [commit]);
  const updateGoal = useCallback((id: string, fn: (g: Goal) => Goal) =>
    update((gs) => gs.map((g) => (g.id === id ? fn(g) : g))), [update]);
  const updateCategories = useCallback((fn: (cs: Category[]) => Category[]) =>
    commit({ ...latest.current, categories: fn(latest.current.categories) }), [commit]);

  return { goals: data?.goals ?? null, categories: data?.categories ?? [], saveState, update, updateGoal, updateCategories };
}
