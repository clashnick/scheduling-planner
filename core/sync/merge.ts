import { assemble, flatten, keyOf, type Change, type PlannerData, type TableName } from './rows';

/** A row as it arrives from the server, already trimmed to its content columns. */
export type Pulled = Change;

/**
 * Apply rows pulled from the server to the local data.
 * A row still waiting in the outbox with a newer (or equal) edit keeps the local version:
 * the server will get it on the next push, so the newest edit wins on both sides.
 */
export function mergePulled(local: PlannerData, pulled: Pulled[], pending: Change[]): PlannerData {
  const flat = flatten(local);
  const maps = {
    categories: new Map(flat.categories.map((r) => [r.id, r])),
    goals: new Map(flat.goals.map((r) => [r.id, r])),
    tasks: new Map(flat.tasks.map((r) => [r.id, r])),
  };
  const mine = new Map(pending.map((c) => [keyOf(c), c.row.changed_at]));
  for (const p of pulled) {
    const local = mine.get(keyOf(p));
    if (local !== undefined && local >= p.row.changed_at) continue;
    const map = maps[p.table as TableName] as Map<string, unknown>;
    if (p.row.deleted_at) { map.delete(p.row.id); continue; }
    const { changed_at: _c, deleted_at: _d, ...content } = p.row;
    map.set(p.row.id, content);
  }
  // drop tasks whose goal is gone (deleted on another device)
  const tasks = [...maps.tasks.values()].filter((t) => maps.goals.has(t.goal_id));
  return assemble({ categories: [...maps.categories.values()], goals: [...maps.goals.values()], tasks });
}
