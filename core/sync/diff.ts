import { flatten, type Change, type EventRow, type Flat, type PlannerData, type TableName } from './rows';

const TABLES: TableName[] = ['categories', 'goals', 'tasks'];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Compare two versions of the planner and describe what changed as row upserts
 * (new / edited / deleted rows) plus log events (completed, postponed…).
 * The UI never has to report its edits: every save is diffed here.
 */
export function diffPlanner(prev: PlannerData, next: PlannerData, now: string, newId: () => string): { changes: Change[]; events: EventRow[] } {
  const a = flatten(prev);
  const b = flatten(next);
  const changes: Change[] = [];
  for (const table of TABLES) {
    const before = new Map(a[table].map((r) => [r.id, r]));
    const after = new Set<string>();
    for (const row of b[table]) {
      after.add(row.id);
      const old = before.get(row.id);
      if (!old || !same(old, row)) changes.push({ table, row: { ...row, changed_at: now, deleted_at: null } } as Change);
    }
    for (const [id, row] of before) {
      if (!after.has(id)) changes.push({ table, row: { ...row, changed_at: now, deleted_at: now } } as Change);
    }
  }
  return { changes, events: eventsBetween(a, b, now, newId) };
}

function eventsBetween(a: Flat, b: Flat, at: string, newId: () => string): EventRow[] {
  const out: EventRow[] = [];
  const ev = (kind: string, goal_id: string | null, task_id: string | null, data: Record<string, unknown> = {}) =>
    out.push({ client_id: newId(), goal_id, task_id, kind, data, at });

  const oldGoals = new Map(a.goals.map((g) => [g.id, g]));
  for (const g of b.goals) {
    const old = oldGoals.get(g.id);
    if (!old) { ev('goal.created', g.id, null, { name: g.name, deadline: g.deadline }); continue; }
    for (const x of g.extensions.slice(old.extensions.length)) {
      ev('goal.extended', g.id, null, { days: x.days, reason: x.reason, toDeadline: x.toDeadline });
    }
  }
  const oldTasks = new Map(a.tasks.map((t) => [t.id, t]));
  for (const t of b.tasks) {
    const old = oldTasks.get(t.id);
    if (!old) continue;
    if (!old.done && t.done) ev('task.completed', t.goal_id, t.id, { end: t.end_on, doneOn: t.done_on });
    if (old.done && !t.done) ev('task.reopened', t.goal_id, t.id);
    for (const h of t.history.slice(old.history.length)) {
      if (h.type === 'postpone') ev('task.postponed', t.goal_id, t.id, { days: h.days, reason: h.reason, toEnd: h.toEnd });
    }
  }
  return out;
}
