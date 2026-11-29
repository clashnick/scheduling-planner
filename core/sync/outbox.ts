import { keyOf, type Change, type EventRow } from './rows';

/**
 * Changes made on this device that the server has not confirmed yet.
 * Survives app restarts (it is saved together with the data).
 */
export type Outbox = { changes: Change[]; events: EventRow[] };
export const EMPTY_OUTBOX: Outbox = { changes: [], events: [] };

/** Add changes. Several edits to the same row collapse into the latest one. */
export function enqueue(box: Outbox, changes: Change[], events: EventRow[]): Outbox {
  const byKey = new Map(box.changes.map((c) => [keyOf(c), c]));
  for (const c of changes) byKey.set(keyOf(c), c);
  return { changes: [...byKey.values()], events: [...box.events, ...events] };
}

/** Remove what the server confirmed; a row edited again meanwhile stays queued. */
export function acknowledge(box: Outbox, sent: Outbox): Outbox {
  const sentChanges = new Set(sent.changes);
  const sentEvents = new Set(sent.events.map((e) => e.client_id));
  return {
    changes: box.changes.filter((c) => !sentChanges.has(c)),
    events: box.events.filter((e) => !sentEvents.has(e.client_id)),
  };
}

export const pendingCount = (box: Outbox) => box.changes.length + box.events.length;

/**
 * Order rows so the server never sees a child before its parent:
 * categories, then goals, then tasks from the top level down.
 */
export function pushOrder(changes: Change[]): Change[] {
  const rank = { categories: 0, goals: 1, tasks: 2 } as const;
  const parentOf = new Map<string, string | null>();
  for (const c of changes) if (c.table === 'tasks') parentOf.set(c.row.id, c.row.parent_id);
  const depth = (id: string, seen = new Set<string>()): number => {
    const p = parentOf.get(id);
    if (!p || !parentOf.has(p) || seen.has(p)) return 0;
    seen.add(id);
    return 1 + depth(p, seen);
  };
  return changes
    .map((c, i) => ({ c, i, d: c.table === 'tasks' ? depth(c.row.id) : 0 }))
    .sort((x, y) => rank[x.c.table] - rank[y.c.table] || x.d - y.d || x.i - y.i)
    .map((x) => x.c);
}
