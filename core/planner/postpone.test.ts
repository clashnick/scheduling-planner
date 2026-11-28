import { goal, task } from './fixtures';
import { applyPostpone, planPostpone } from './postpone';

const g = goal({
  deadline: '2026-03-20',
  tasks: [
    task({ id: 'a', start: '2026-03-01', end: '2026-03-05' }),
    task({ id: 'b', start: '2026-03-06', end: '2026-03-10' }),
    task({ id: 'c', start: '2026-03-11', end: '2026-03-15' }),
    task({ id: 'd', start: '2026-03-12', end: '2026-03-13', done: true }), // done: never moves
    task({ id: 'e', start: '2026-03-04', end: '2026-03-08' }), // overlaps a, starts before a ends: never moves
  ],
});

function plan(id: string, end: string, cascade = true) {
  const r = planPostpone(g, id, end, cascade);
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

describe('planPostpone', () => {
  it('computes the delta', () => expect(plan('a', '2026-03-08').delta).toBe(3));

  it('cascade moves only unfinished tasks that start after the old end', () => {
    const p = plan('a', '2026-03-08');
    expect(p.shifts.map((s) => s.taskId)).toEqual(['b', 'c']);
    expect(p.shifts[0]?.to).toEqual({ start: '2026-03-09', end: '2026-03-13' });
  });

  it('without cascade nothing else moves', () => {
    expect(plan('a', '2026-03-08', false).shifts).toEqual([]);
  });

  it('reports overrun past the goal deadline', () => {
    const p = plan('a', '2026-03-12'); // +7 → c ends 03-22
    expect(p.lastEnd).toBe('2026-03-22');
    expect(p.overrunDays).toBe(2);
  });

  it('rejects bad input', () => {
    expect(planPostpone(g, 'zzz', '2026-03-08', true)).toEqual({ ok: false, error: 'task_not_found' });
    expect(planPostpone(g, 'd', '2026-03-20', true)).toEqual({ ok: false, error: 'task_done' });
    expect(planPostpone(g, 'a', '2026-03-05', true)).toEqual({ ok: false, error: 'end_not_later' });
    expect(planPostpone(g, 'a', '2026-02-31', true)).toEqual({ ok: false, error: 'invalid_date' });
  });

  it('does not touch the goal', () => {
    const before = JSON.stringify(g);
    plan('a', '2026-03-08');
    expect(JSON.stringify(g)).toBe(before);
  });
});

describe('applyPostpone', () => {
  const p = plan('a', '2026-03-08');

  it('requires a reason', () => {
    expect(applyPostpone(g, p, '   ', '2026-03-04')).toEqual({ ok: false, error: 'reason_required' });
  });

  it('moves tasks and records history on each', () => {
    const r = applyPostpone(g, p, '  Got sick ', '2026-03-04');
    if (!r.ok) throw new Error(r.error);
    const byId = Object.fromEntries(r.value.tasks.map((t) => [t.id, t]));
    expect(byId.a?.end).toBe('2026-03-08');
    expect(byId.a?.history).toEqual([
      { type: 'postpone', on: '2026-03-04', fromEnd: '2026-03-05', toEnd: '2026-03-08', days: 3, reason: 'Got sick' },
    ]);
    expect(byId.b?.history[0]).toMatchObject({ type: 'shift', causeTaskId: 'a', days: 3 });
    expect(byId.d).toBe(g.tasks[3]); // untouched tasks keep identity
  });

  it('never mutates the input goal', () => {
    const before = JSON.stringify(g);
    applyPostpone(g, p, 'reason', '2026-03-04');
    expect(JSON.stringify(g)).toBe(before);
  });

  it('keeps earlier history when postponed twice', () => {
    const r1 = applyPostpone(g, p, 'first', '2026-03-04');
    if (!r1.ok) throw new Error(r1.error);
    const p2 = planPostpone(r1.value, 'a', '2026-03-09', true);
    if (!p2.ok) throw new Error(p2.error);
    const r2 = applyPostpone(r1.value, p2.value, 'second', '2026-03-05');
    if (!r2.ok) throw new Error(r2.error);
    const a = r2.value.tasks.find((t) => t.id === 'a');
    expect(a?.history.map((h) => h.type === 'postpone' && h.reason)).toEqual(['first', 'second']);
  });
});
