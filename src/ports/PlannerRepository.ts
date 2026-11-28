import type { Goal } from '../../core/planner';

/**
 * Port: how the Planner module loads and saves goals.
 * The module only knows this interface; adapters decide where data lives
 * (localStorage now, Supabase later), so swapping backends never touches UI code.
 */
export interface PlannerRepository {
  load(): Promise<Goal[]>;
  save(goals: Goal[]): Promise<void>;
}
