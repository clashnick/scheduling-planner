import { canDeleteCategory, categoryStats, normalizeIcon } from './category';
import { goal, task } from './fixtures';

const g1 = goal({
  id: 'g1', categoryId: 'work', budget: 300, deadline: '2026-03-31',
  tasks: [
    task({ id: 'a', start: '2026-03-01', end: '2026-03-05', done: true, budget: 100,
      tasks: [task({ id: 'a1', start: '2026-03-01', end: '2026-03-02', done: true }), task({ id: 'a2', start: '2026-03-03', end: '2026-03-04' })] }),
    task({ id: 'b', start: '2026-03-06', end: '2026-03-08', budget: 250, tasks: [task({ id: 'b1', start: '2026-03-06', end: '2026-03-06', tasks: [task({ id: 'b1x', start: '2026-03-06', end: '2026-03-06' })] })] }),
  ],
});
const g2 = goal({ id: 'g2', categoryId: 'work', budget: 0, deadline: '2026-03-02', tasks: [task({ id: 'c', start: '2026-03-01', end: '2026-03-01', done: true })] });

describe('categoryStats', () => {
  const s = categoryStats([g1, g2], '2026-03-10');
  it('counts goals, top-level tasks and all deeper subtasks', () => {
    expect(s.goals).toEqual({ done: 1, total: 2 });
    expect(s.tasks).toEqual({ done: 2, total: 3 });
    expect(s.subtasks).toEqual({ done: 1, total: 4 });
  });
  it('rolls up budgets across goals', () => {
    expect(s.budget).toEqual({ planned: 350, cap: 300, over: true });
  });
  it('counts late tasks', () => expect(s.lateTasks).toBe(1));
  it('an empty type is all zeros', () => {
    expect(categoryStats([], '2026-03-10').goals).toEqual({ done: 0, total: 0 });
  });
});

describe('canDeleteCategory', () => {
  it('blocks a type that still has goals', () => {
    expect(canDeleteCategory([g1, g2], 'work')).toEqual({ ok: false, error: 'has_goals', count: 2 });
  });
  it('allows an empty type', () => expect(canDeleteCategory([g1, g2], 'personal')).toEqual({ ok: true }));
});

describe('normalizeIcon', () => {
  it('turns old emoji into icon names', () => {
    expect(normalizeIcon('💼')).toBe('briefcase');
    expect(normalizeIcon('✈️')).toBe('travel');
  });
  it('keeps valid names and replaces unknown ones', () => {
    expect(normalizeIcon('laptop')).toBe('laptop');
    expect(normalizeIcon('🦄')).toBe('star');
  });
});
