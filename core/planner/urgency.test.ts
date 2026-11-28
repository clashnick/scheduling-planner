import { goal, task } from './fixtures';
import { goalStats, isGoalOverdue, taskState } from './urgency';

describe('taskState', () => {
  // 9-day task: Mar 1..Mar 9. Yellow when remaining < 3 days.
  const t = task({ id: 't', start: '2026-03-01', end: '2026-03-09' });

  it('waits before the start', () => expect(taskState(t, '2026-02-28')).toBe('wait'));
  it('is live on the first day', () => expect(taskState(t, '2026-03-01')).toBe('live'));
  it('is live with exactly 1/3 left (3 of 9 days)', () => expect(taskState(t, '2026-03-06')).toBe('live'));
  it('turns yellow just under 1/3 left', () => expect(taskState(t, '2026-03-07')).toBe('soon'));
  it('is yellow on the last day', () => expect(taskState(t, '2026-03-09')).toBe('soon'));
  it('turns red the day after the end', () => expect(taskState(t, '2026-03-10')).toBe('late'));
  it('done beats every other state', () => {
    expect(taskState({ ...t, done: true }, '2026-04-01')).toBe('done');
  });
  it('a one-day task is yellow on its day', () => {
    expect(taskState(task({ id: 'x', start: '2026-03-05', end: '2026-03-05' }), '2026-03-05')).toBe('soon');
  });
});

describe('goal overdue (purple)', () => {
  const g = goal({ deadline: '2026-03-10', tasks: [task({ id: 'a', start: '2026-03-01', end: '2026-03-05' })] });
  it('is not overdue on the deadline day', () => expect(isGoalOverdue(g, '2026-03-10')).toBe(false));
  it('is overdue the day after', () => expect(isGoalOverdue(g, '2026-03-11')).toBe(true));
  it('is never overdue once complete', () => {
    const done = { ...g, tasks: g.tasks.map((t) => ({ ...t, done: true })) };
    expect(isGoalOverdue(done, '2026-04-01')).toBe(false);
  });
  it('a goal with no tasks is not complete, so it can go overdue', () => {
    expect(isGoalOverdue(goal({ deadline: '2026-03-10', tasks: [] }), '2026-03-11')).toBe(true);
  });
});

describe('goalStats', () => {
  const g = goal({
    deadline: '2026-03-10',
    tasks: [
      task({ id: 'b', start: '2026-03-06', end: '2026-03-12' }),
      task({ id: 'a', start: '2026-03-01', end: '2026-03-03', done: true }),
    ],
  });
  const s = goalStats(g, '2026-03-04');

  it('counts progress', () => {
    expect([s.done, s.total, s.percent]).toEqual([1, 2, 50]);
  });
  it('reports how far the plan runs past the deadline', () => {
    expect(s.lastEnd).toBe('2026-03-12');
    expect(s.plannedOverrun).toBe(2);
  });
  it('picks the earliest unfinished task as next', () => expect(s.nextTask?.id).toBe('b'));
  it('handles an empty goal', () => {
    const e = goalStats(goal({ tasks: [] }), '2026-03-01');
    expect([e.percent, e.lastEnd, e.plannedOverrun, e.nextTask]).toEqual([0, null, 0, null]);
  });
});
