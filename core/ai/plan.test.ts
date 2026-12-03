import { allIds, LIMITS, normalizePlan, pickSelected, planSchema } from './plan';

const range = { start: '2026-12-01', end: '2027-03-01' };
let n = 0;
const opts = { newId: () => `id${++n}`, today: '2026-12-03' };
const norm = (raw: unknown, r = range) => normalizePlan(raw, r, opts);

describe('normalizePlan: AI output is untrusted', () => {
  it('builds tasks with subtasks from a good answer', () => {
    const out = norm({ tasks: [
      { name: 'Сонсгол', detail: 'Cambridge тест', start: '2026-12-01', end: '2027-01-15', subtasks: [{ name: 'Test 1', start: '2026-12-02', end: '2026-12-05' }] },
      { name: 'Бичих', start: '2027-01-16', end: '2027-02-20' },
    ] });
    expect(out.map((t) => [t.name, t.start, t.end, t.tasks.length])).toEqual([['Сонсгол', '2026-12-01', '2027-01-15', 1], ['Бичих', '2027-01-16', '2027-02-20', 0]]);
    expect(out[0]!).toMatchObject({ detail: 'Cambridge тест', done: false, doneOn: null, createdOn: '2026-12-03', budget: 0, history: [], notes: [] });
  });
  it('accepts a bare list too, and ignores garbage', () => {
    expect(norm([{ name: 'A', start: '2026-12-01', end: '2026-12-02' }])).toHaveLength(1);
    for (const bad of [null, 'text', 42, {}, { tasks: 'x' }, [1, 'a', null, []]]) expect(norm(bad)).toEqual([]);
  });
  it('drops nameless and duplicate tasks; trims and shortens names', () => {
    const out = norm([{ name: '  ' }, { name: 'Run' }, { name: 'run' }, { name: '  Long   name  '.padEnd(400, 'x') }]);
    expect(out.map((t) => t.name.length <= LIMITS.name)).toEqual([true, true]);
    expect(out[0]!.name).toBe('Run');
    expect(out[1]!.name.startsWith('Long name')).toBe(true);
  });
  it('pulls dates inside the goal; missing or invalid dates take the parent range', () => {
    const [a, b, c] = norm([
      { name: 'Too early', start: '2025-01-01', end: '2026-12-10' },
      { name: 'Too late', start: '2027-02-25', end: '2028-01-01' },
      { name: 'No dates', start: 'tomorrow', end: '2027-13-40' },
    ]);
    expect([a!.start, a!.end]).toEqual(['2026-12-01', '2026-12-10']);
    expect([b!.start, b!.end]).toEqual(['2027-02-25', '2027-03-01']);
    expect([c!.start, c!.end]).toEqual(['2026-12-01', '2027-03-01']);
  });
  it('swaps end-before-start', () => {
    const [t] = norm([{ name: 'X', start: '2027-01-10', end: '2027-01-02' }]);
    expect([t!.start, t!.end]).toEqual(['2027-01-02', '2027-01-10']);
  });
  it('keeps subtasks inside their parent, not just inside the goal', () => {
    const [p] = norm([{ name: 'P', start: '2026-12-10', end: '2026-12-20', subtasks: [{ name: 'C', start: '2026-12-01', end: '2027-02-01' }] }]);
    expect([p!.tasks[0]!.start, p!.tasks[0]!.end]).toEqual(['2026-12-10', '2026-12-20']);
  });
  it('caps counts and depth', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ name: `T${i}`, start: '2026-12-01', end: '2026-12-02' }));
    expect(norm(many)).toHaveLength(LIMITS.topTasks);
    const deep = [{ name: 'L1', start: '2026-12-01', end: '2026-12-31', subtasks: [{ name: 'L2', start: '2026-12-01', end: '2026-12-31',
      subtasks: [{ name: 'L3', start: '2026-12-01', end: '2026-12-31', subtasks: [{ name: 'L4', start: '2026-12-01', end: '2026-12-31' }] }] }] }];
    expect(norm(deep)[0]!.tasks[0]!.tasks[0]!.tasks).toEqual([]);
    const wide = [{ name: 'P', start: '2026-12-01', end: '2026-12-31', subtasks: many }];
    expect(norm(wide)[0]!.tasks).toHaveLength(LIMITS.subtasks);
  });
  it('works when the goal range is given backwards', () => {
    expect(norm([{ name: 'X' }], { start: '2027-01-10', end: '2027-01-01' })[0]).toMatchObject({ start: '2027-01-01', end: '2027-01-10' });
  });
});

describe('preview selection', () => {
  const tree = norm([{ name: 'A', start: '2026-12-01', end: '2026-12-31', subtasks: [{ name: 'A1' }, { name: 'A2' }] }, { name: 'B' }]);
  it('lists every id', () => expect(allIds(tree)).toHaveLength(4));
  it('unselected parent drops its branch; unselected child is removed', () => {
    const a = tree[0]!; const b = tree[1]!;
    expect(pickSelected(tree, new Set([a.id, a.tasks[0]!.id, b.id])).map((t) => [t.name, t.tasks.map((c) => c.name)])).toEqual([['A', ['A1']], ['B', []]]);
    expect(pickSelected(tree, new Set([a.tasks[0]!.id, b.id])).map((t) => t.name)).toEqual(['B']);
  });
});

describe('planSchema', () => {
  it('nests three levels without recursion', () => {
    const s = JSON.stringify(planSchema());
    expect(s.split('"subtasks"').length - 1).toBe(2);
    expect(s).not.toContain('$ref');
  });
});
