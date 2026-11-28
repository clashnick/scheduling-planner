import { extendDeadline } from './extend';
import { goal } from './fixtures';

const g = goal({ deadline: '2026-03-10', tasks: [] });

describe('extendDeadline', () => {
  it('moves the deadline and keeps history', () => {
    const r = extendDeadline(g, '2026-03-17', 'Exam moved', '2026-03-09');
    if (!r.ok) throw new Error(r.error);
    expect(r.value.deadline).toBe('2026-03-17');
    expect(r.value.extensions).toEqual([
      { on: '2026-03-09', fromDeadline: '2026-03-10', toDeadline: '2026-03-17', days: 7, reason: 'Exam moved' },
    ]);
    expect(g.deadline).toBe('2026-03-10');
  });
  it('rejects bad input', () => {
    expect(extendDeadline(g, '2026-03-10', 'x', '2026-03-01')).toEqual({ ok: false, error: 'deadline_not_later' });
    expect(extendDeadline(g, '2026-03-12', ' ', '2026-03-01')).toEqual({ ok: false, error: 'reason_required' });
    expect(extendDeadline(g, 'tomorrow', 'x', '2026-03-01')).toEqual({ ok: false, error: 'invalid_date' });
  });
});
