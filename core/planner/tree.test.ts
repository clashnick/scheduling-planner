import { applyPostpone, planPostpone } from './postpone';
import { editDates } from './extend';
import { goal, task } from './fixtures';
import { countBelow, countTasks, findPath, removeTask, shiftTree, updateTask } from './tree';

const leaf = task({ id: 'a1a', start: '2026-03-02', end: '2026-03-02' });
const a1 = task({ id: 'a1', start: '2026-03-01', end: '2026-03-03', tasks: [leaf] });
const a2 = task({ id: 'a2', start: '2026-03-04', end: '2026-03-05', done: true });
const a = task({ id: 'a', start: '2026-03-01', end: '2026-03-05', tasks: [a1, a2] });
const b = task({ id: 'b', start: '2026-03-06', end: '2026-03-10', tasks: [task({ id: 'b1', start: '2026-03-06', end: '2026-03-07' })] });
const tree = [a, b];

describe('tree helpers', () => {
  it('finds the path to a nested task', () => {
    expect(findPath(tree, 'a1a')?.map((t) => t.id)).toEqual(['a', 'a1', 'a1a']);
    expect(findPath(tree, 'zzz')).toBeNull();
  });
  it('updates a deep task and keeps untouched branches identical', () => {
    const next = updateTask(tree, 'a1a', (t) => ({ ...t, name: 'renamed' }));
    expect(findPath(next, 'a1a')?.at(-1)?.name).toBe('renamed');
    expect(next[1]).toBe(b);
    expect(tree[0]?.tasks[0]?.tasks[0]?.name).toBe('a1a');
  });
  it('removes a task with its subtree', () => {
    const next = removeTask(tree, 'a1');
    expect(findPath(next, 'a1')).toBeNull();
    expect(findPath(next, 'a1a')).toBeNull();
    expect(findPath(next, 'a2')).not.toBeNull();
  });
  it('shifts unfinished subtasks, leaves finished ones', () => {
    const s = shiftTree(a.tasks, 2);
    expect(s[0]?.start).toBe('2026-03-03');
    expect(s[0]?.tasks[0]?.start).toBe('2026-03-04');
    expect(s[1]?.start).toBe('2026-03-04'); // a2 is done: stays
  });
  it('counts tasks at every depth', () => {
    expect(countTasks(tree)).toEqual({ total: 6, done: 1 });
    // below the top level only: a1, a1a, a2, b1 (a and b themselves are not counted)
    expect(countBelow(tree)).toEqual({ total: 4, done: 1 });
    expect(countBelow([])).toEqual({ total: 0, done: 0 });
  });
});

describe('postpone with subtasks', () => {
  it('cascade moves a later task together with its subtasks', () => {
    const g = goal({ tasks: tree });
    const p = planPostpone(g, 'a', '2026-03-08', true);
    if (!p.ok) throw new Error(p.error);
    const r = applyPostpone(g, p.value, 'sick', '2026-03-04');
    if (!r.ok) throw new Error(r.error);
    const nb = r.value.tasks.find((t) => t.id === 'b');
    expect(nb?.start).toBe('2026-03-09');
    expect(nb?.tasks[0]?.start).toBe('2026-03-09');
  });
  it('works inside a task (task as container)', () => {
    const container = { tasks: a.tasks, deadline: a.end, budget: 0 };
    const p = planPostpone(container, 'a1', '2026-03-06', true);
    if (!p.ok) throw new Error(p.error);
    expect(p.value.overrunDays).toBe(1); // runs one day past the parent task's end
  });
});

describe('editDates', () => {
  it('moves dates in any direction without history', () => {
    const r = editDates(goal({ tasks: [] }), '2026-02-20', '2026-03-10', 'deadline');
    if (!r.ok) throw new Error(r.error);
    expect([r.value.start, r.value.deadline, r.value.extensions.length]).toEqual(['2026-02-20', '2026-03-10', 0]);
  });
  it('rejects end before start', () => {
    expect(editDates(a, '2026-03-05', '2026-03-01', 'end')).toEqual({ ok: false, error: 'end_before_start' });
  });
});
