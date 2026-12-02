import { goal, task } from '../planner/fixtures';
import type { Category } from '../planner';
import {
  acknowledge, assemble, diffPlanner, EMPTY, EMPTY_OUTBOX, enqueue, ensureUuids, flatten, isUuid,
  mergePulled, pendingCount, pickRow, pushOrder, type Change, type PlannerData,
} from './index';

const cat: Category = { id: 'c1', name: 'Ажил', icon: 'briefcase', color: 3, notes: [] };
const T0 = '2026-11-29T10:00:00.000Z';
const T1 = '2026-11-29T11:00:00.000Z';
let n = 0;
const id = () => `e${++n}`;

const sample = (): PlannerData => ({
  categories: [cat, { id: 'c2', name: 'Хувийн', icon: 'home', color: 0, notes: [] }],
  goals: [goal({
    id: 'g1', categoryId: 'c1', tasks: [
      task({ id: 't1', start: '2026-03-01', end: '2026-03-10', tasks: [task({ id: 't1a', start: '2026-03-02', end: '2026-03-05' })] }),
      task({ id: 't2', start: '2026-03-11', end: '2026-03-20' }),
    ],
  })],
});

describe('flatten / assemble', () => {
  it('round-trips a nested tree exactly', () => {
    const d = sample();
    expect(assemble(flatten(d))).toEqual(d);
  });
  it('links subtasks by parent_id and keeps order as position', () => {
    const rows = flatten(sample()).tasks;
    expect(rows.map((t) => [t.id, t.parent_id, t.position])).toEqual([['t1', null, 0], ['t1a', 't1', 0], ['t2', null, 1]]);
  });
  it('rebuilds order from position even if rows arrive shuffled', () => {
    const f = flatten(sample());
    expect(assemble({ ...f, tasks: [...f.tasks].reverse(), categories: [...f.categories].reverse() })).toEqual(sample());
  });
  it('pickRow drops server-only columns', () => {
    const r = pickRow('categories', { id: 'c1', name: 'A', icon: 'star', color: 1, position: 0, owner_id: 'u', updated_at: 'x' });
    expect(r).toEqual({ id: 'c1', name: 'A', icon: 'star', color: 1, position: 0, notes: [] });
  });
});

describe('diffPlanner', () => {
  it('first upload: every row is new', () => {
    const { changes } = diffPlanner(EMPTY, sample(), T0, id);
    expect(changes.map((c) => `${c.table}:${c.row.id}`)).toEqual(['categories:c1', 'categories:c2', 'goals:g1', 'tasks:t1', 'tasks:t1a', 'tasks:t2']);
    expect(changes.every((c) => c.row.changed_at === T0 && c.row.deleted_at === null)).toBe(true);
  });
  it('no change → nothing to send', () => {
    expect(diffPlanner(sample(), sample(), T0, id)).toEqual({ changes: [], events: [] });
  });
  it('editing one subtask sends only that row', () => {
    const next = sample();
    next.goals[0]!.tasks[0]!.tasks[0]!.name = 'renamed';
    const { changes } = diffPlanner(sample(), next, T0, id);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.row).toMatchObject({ id: 't1a', name: 'renamed' });
  });
  it('deleting a task sends a soft delete for it and its subtasks', () => {
    const next = sample();
    next.goals[0]!.tasks.shift();
    const { changes } = diffPlanner(sample(), next, T0, id);
    const deleted = changes.filter((c) => c.row.deleted_at).map((c) => c.row.id);
    expect(deleted.sort()).toEqual(['t1', 't1a']);
    // t2 moved from position 1 to 0
    expect(changes.find((c) => c.row.id === 't2')!.row).toMatchObject({ position: 0, deleted_at: null });
  });
  it('logs completed, reopened and postponed events', () => {
    const done = sample();
    done.goals[0]!.tasks[1] = { ...done.goals[0]!.tasks[1]!, done: true, doneOn: '2026-03-12' };
    expect(diffPlanner(sample(), done, T0, id).events.map((e) => e.kind)).toEqual(['task.completed']);
    expect(diffPlanner(done, sample(), T0, id).events.map((e) => e.kind)).toEqual(['task.reopened']);

    const moved = sample();
    moved.goals[0]!.tasks[1]!.history = [{ type: 'postpone', on: '2026-03-15', fromEnd: '2026-03-20', toEnd: '2026-03-23', days: 3, reason: 'өвчтэй' }];
    const [e] = diffPlanner(sample(), moved, T0, id).events;
    expect(e).toMatchObject({ kind: 'task.postponed', goal_id: 'g1', task_id: 't2', data: { days: 3, reason: 'өвчтэй' }, at: T0 });
  });
  it('logs a new goal', () => {
    expect(diffPlanner(EMPTY, sample(), T0, id).events.map((e) => e.kind)).toEqual(['goal.created']);
  });
});

describe('outbox', () => {
  it('collapses several edits of one row into the latest', () => {
    const a = diffPlanner(EMPTY, sample(), T0, id);
    const next = sample();
    next.categories[0] = { ...cat, name: 'Ажил 2' };
    const b = diffPlanner(sample(), next, T1, id);
    const box = enqueue(enqueue(EMPTY_OUTBOX, a.changes, a.events), b.changes, b.events);
    expect(box.changes).toHaveLength(6);
    expect(box.changes.find((c) => c.row.id === 'c1')!.row).toMatchObject({ name: 'Ажил 2', changed_at: T1 });
  });
  it('acknowledge keeps rows edited again while the push was in flight', () => {
    const a = diffPlanner(EMPTY, sample(), T0, id);
    const sent = enqueue(EMPTY_OUTBOX, a.changes, a.events);
    const next = sample();
    next.categories[0] = { ...cat, name: 'edited mid-push' };
    const later = diffPlanner(sample(), next, T1, id);
    const box = enqueue(sent, later.changes, later.events);
    const left = acknowledge(box, sent);
    expect(left.changes.map((c) => c.row.id)).toEqual(['c1']);
    expect(left.events).toEqual([]);
    expect(pendingCount(acknowledge(left, left))).toBe(0);
  });
  it('pushOrder sends parents before children', () => {
    const { changes } = diffPlanner(EMPTY, sample(), T0, id);
    const shuffled = [...changes].reverse();
    expect(pushOrder(shuffled).map((c) => c.row.id)).toEqual(['c2', 'c1', 'g1', 't2', 't1', 't1a']);
  });
});

describe('mergePulled', () => {
  const row = (c: Change, patch: Record<string, unknown>): Change => ({ ...c, row: { ...c.row, ...patch } } as Change);
  const base = () => diffPlanner(EMPTY, sample(), T0, id).changes;

  it('applies a newer edit from another device', () => {
    const t2 = row(base().find((c) => c.row.id === 't2')!, { name: 'from web', changed_at: T1 });
    const merged = mergePulled(sample(), [t2], []);
    expect(merged.goals[0]!.tasks[1]!.name).toBe('from web');
  });
  it('a pending local edit that is newer beats the pulled row', () => {
    const local = sample();
    local.goals[0]!.tasks[1]!.name = 'mine';
    const pending = diffPlanner(sample(), local, T1, id).changes;
    const remote = row(base().find((c) => c.row.id === 't2')!, { name: 'older remote', changed_at: T0 });
    expect(mergePulled(local, [remote], pending).goals[0]!.tasks[1]!.name).toBe('mine');
  });
  it('a remote delete removes the row; deleting a goal drops its tasks', () => {
    const g = row(base().find((c) => c.row.id === 'g1')!, { deleted_at: T1, changed_at: T1 });
    const merged = mergePulled(sample(), [g], []);
    expect(merged.goals).toEqual([]);
    expect(flatten(merged).tasks).toEqual([]);
  });
  it('rows new to this device are added in place', () => {
    const merged = mergePulled(EMPTY, base(), []);
    expect(merged).toEqual(sample());
  });
});

describe('ensureUuids', () => {
  it('replaces old text ids and repoints goals', () => {
    let k = 0;
    const uid = () => `00000000-0000-4000-8000-00000000000${++k}`;
    const out = ensureUuids({ categories: [{ ...cat, id: 'work' }], goals: [goal({ id: 'g', categoryId: 'work', tasks: [] })] }, uid);
    expect(isUuid(out.categories[0]!.id)).toBe(true);
    expect(out.goals[0]!.categoryId).toBe(out.categories[0]!.id);
    expect(isUuid(out.goals[0]!.id)).toBe(true);
  });
  it('returns the same object when ids are already uuids', () => {
    const d: PlannerData = { categories: [{ ...cat, id: crypto.randomUUID() }], goals: [] };
    expect(ensureUuids(d, () => 'x')).toBe(d);
  });
});
