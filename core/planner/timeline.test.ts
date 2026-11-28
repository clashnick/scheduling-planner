import { timelineView } from './timeline';
import { task } from './fixtures';
import { taskState } from './urgency';

describe('timelineView', () => {
  // 100-day plan: Jan 1 .. Apr 10, 2026
  const S = '2026-01-01', E = '2026-04-10';

  it('3 of 100 days gone puts the dot at 3%', () => {
    const v = timelineView(S, E, '2026-01-04');
    expect([v.total, v.elapsed, v.dotAt, v.phase]).toEqual([100, 3, 0.03, 'running']);
    expect(v.left).toBe(96);
  });
  it('first day is 0%', () => expect(timelineView(S, E, S).dotAt).toBe(0));
  it('before the start there is a countdown and no progress', () => {
    const v = timelineView(S, E, '2025-12-27');
    expect([v.phase, v.startsIn, v.dotAt]).toEqual(['before', 5, 0]);
  });
  it('late: the track grows, the end marker moves left, the dot sits at the tip', () => {
    const v = timelineView(S, E, '2026-04-15');
    expect([v.phase, v.overdue, v.dotAt]).toEqual(['late', 5, 1]);
    expect(v.endAt).toBeCloseTo(100 / 105);
  });
  it('done is never late', () => {
    expect(timelineView(S, E, '2026-05-01', true).phase).toBe('done');
  });

  // the yellow zone must agree with taskState on every day
  it.each([1, 2, 3, 4, 9, 10, 30, 100])('yellow zone matches taskState for a %i-day task', (n) => {
    const start = '2026-03-01';
    const end = new Date(Date.UTC(2026, 2, n)).toISOString().slice(0, 10);
    const t = task({ id: 't', start, end });
    for (let d = 0; d < n; d++) {
      const day = new Date(Date.UTC(2026, 2, 1 + d)).toISOString().slice(0, 10);
      const v = timelineView(start, end, day);
      expect(v.phase === 'soon').toBe(taskState(t, day) === 'soon');
      expect(v.dotAt >= v.soonFrom).toBe(v.phase === 'soon');
    }
  });
});
