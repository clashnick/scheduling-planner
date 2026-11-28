import { budgetRollup, formatMoney, parseMoney } from './budget';
import { goal, task } from './fixtures';

describe('budgetRollup', () => {
  const tasks = [
    task({ id: 'a', start: '2026-03-01', end: '2026-03-02', budget: 200_000 }),
    task({ id: 'b', start: '2026-03-03', end: '2026-03-04', budget: 150_000 }),
  ];
  it('flags overspend', () => {
    expect(budgetRollup(goal({ budget: 300_000, tasks }))).toEqual({
      planned: 350_000, cap: 300_000, over: true, overBy: 50_000, percent: 100,
    });
  });
  it('is fine exactly at the cap', () => {
    expect(budgetRollup(goal({ budget: 350_000, tasks })).over).toBe(false);
  });
  it('never flags when no cap is set', () => {
    expect(budgetRollup(goal({ budget: 0, tasks }))).toMatchObject({ over: false, percent: 0 });
  });
});

describe('parseMoney', () => {
  it.each([
    ['', 0], ['300000', 300_000], ['300k', 300_000], ['1.5m', 1_500_000],
    ['300 000 ₮', 300_000], ['300,000', 300_000], ['50к', 50_000], ['2М', 2_000_000],
  ])('%j → %i', (input, out) => expect(parseMoney(input)).toBe(out));
  it.each(['abc', '-5', '1.2.3', '10kk'])('rejects %j', (input) => expect(parseMoney(input)).toBeNull());
});

describe('formatMoney', () => {
  it.each([[950, '950'], [12_500, '12.5k'], [1_500_000, '1.5M']])('%i → %s', (n, s) =>
    expect(formatMoney(n)).toBe(s));
});
