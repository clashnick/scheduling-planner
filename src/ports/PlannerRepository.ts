import type { Category, Goal } from '../../core/planner';

export type PlannerData = { goals: Goal[]; categories: Category[] };

/**
 * Port: how the Planner module loads and saves its data.
 * The module only knows this interface; adapters decide where data lives
 * (localStorage now, Supabase later), so swapping backends never touches UI code.
 */
export interface PlannerRepository {
  load(): Promise<PlannerData>;
  save(data: PlannerData): Promise<void>;
}
