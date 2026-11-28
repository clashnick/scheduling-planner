import { useCallback, useEffect, useRef, useState } from 'react';
import type { Goal } from '../../../core/planner';
import type { PlannerRepository } from '../../ports/PlannerRepository';

export type SaveState = 'loading' | 'saved' | 'saving' | 'error';

/** Holds the goal list in memory and writes every change through the repository port. */
export function usePlanner(repo: PlannerRepository) {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('loading');
  const latest = useRef<Goal[]>([]);

  useEffect(() => {
    let alive = true;
    repo.load().then((g) => {
      if (!alive) return;
      latest.current = g;
      setGoals(g);
      setSaveState('saved');
    });
    return () => {
      alive = false;
    };
  }, [repo]);

  const update = useCallback(
    (fn: (goals: Goal[]) => Goal[]) => {
      const next = fn(latest.current);
      latest.current = next;
      setGoals(next);
      setSaveState('saving');
      repo.save(next).then(
        () => setSaveState('saved'),
        () => setSaveState('error'),
      );
    },
    [repo],
  );

  const updateGoal = useCallback(
    (id: string, fn: (g: Goal) => Goal) => update((gs) => gs.map((g) => (g.id === id ? fn(g) : g))),
    [update],
  );

  return { goals, saveState, update, updateGoal };
}
