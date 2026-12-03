import { goal, task } from '../planner/fixtures';
import { coachSchema, normalizeCoach, plannerContext, trimHistory, COACH_LIMITS, type ChatMessage } from './coach';

const today = '2026-12-04';
const opts = { today, categoryIds: ['work', 'personal'] };

describe('normalizeCoach', () => {
  it('passes a plain answer through, with no proposal', () => {
    expect(normalizeCoach({ reply: 'Сайн уу!', action: 'none' }, opts)).toEqual({ reply: 'Сайн уу!', proposal: null });
  });
  it('never returns an empty reply', () => {
    expect(normalizeCoach(null, opts).reply).toMatch(/ойлгосонгүй/);
    expect(normalizeCoach({ reply: '   ' }, opts).reply).toMatch(/ойлгосонгүй/);
  });
  it('keeps a valid goal proposal', () => {
    const t = normalizeCoach({ reply: 'Ок', action: 'create_goal', goal: { name: 'IELTS 7.0 авах', categoryId: 'personal', start: today, deadline: '2027-03-01', summary: 'Одоо 6.0' } }, opts);
    expect(t.proposal).toEqual({ name: 'IELTS 7.0 авах', categoryId: 'personal', start: today, deadline: '2027-03-01', summary: 'Одоо 6.0' });
  });
  it('ignores a goal unless the action asks for it', () => {
    expect(normalizeCoach({ reply: 'x', action: 'none', goal: { name: 'A', categoryId: 'work', start: today, deadline: '2027-01-01', summary: '' } }, opts).proposal).toBeNull();
  });
  it('drops a proposal without a name', () => {
    expect(normalizeCoach({ reply: 'x', action: 'create_goal', goal: { name: ' ', categoryId: 'work' } }, opts).proposal).toBeNull();
  });
  it('fixes an unknown type, past or broken dates, and far-away deadlines', () => {
    const p = (goalIn: Record<string, unknown>) => normalizeCoach({ reply: 'x', action: 'create_goal', goal: { name: 'A', summary: '', ...goalIn } }, opts).proposal!;
    expect(p({ categoryId: 'nope', start: today, deadline: '2027-01-01' }).categoryId).toBe('work');
    expect(p({ categoryId: 'work', start: '2020-01-01', deadline: '2027-01-01' }).start).toBe(today);
    expect(p({ categoryId: 'work', start: 'soon', deadline: 'later' })).toMatchObject({ start: today, deadline: '2027-01-03' });
    expect(p({ categoryId: 'work', start: today, deadline: today }).deadline).toBe('2027-01-03');
    expect(p({ categoryId: 'work', start: today, deadline: '2099-01-01' }).deadline < '2030-12-31').toBe(true);
    const swapped = p({ categoryId: 'work', start: '2027-02-01', deadline: '2027-01-01' });
    expect(swapped.start < swapped.deadline).toBe(true);
  });
  it('does not propose anything when the user has no types', () => {
    expect(normalizeCoach({ reply: 'x', action: 'create_goal', goal: { name: 'A' } }, { today, categoryIds: [] }).proposal).toBeNull();
  });
});

describe('trimHistory', () => {
  it('starts with the user and keeps only the last messages, cut to length', () => {
    const msgs: ChatMessage[] = [{ role: 'assistant', text: 'Сайн уу' }, ...Array.from({ length: 30 }, (_, i): ChatMessage => ({ role: i % 2 ? 'assistant' : 'user', text: 'x'.repeat(3000) }))];
    const out = trimHistory(msgs);
    expect(out[0]!.role).toBe('user');
    expect(out.length).toBeLessThanOrEqual(COACH_LIMITS.messages);
    expect(out.every((m) => m.text.length <= COACH_LIMITS.messageChars)).toBe(true);
  });
});

describe('plannerContext', () => {
  const cats = [{ id: 'work', name: 'Мэргэжил', icon: 'briefcase', color: 0, notes: [] }];
  it('lists goals, open tasks with their state, and skips finished tasks', () => {
    const g = goal({
      name: 'React сурах', categoryId: 'work', start: '2026-12-01', deadline: '2027-01-31',
      tasks: [
        task({ id: 'a', name: 'Hooks', start: '2026-11-20', end: '2026-12-01', tasks: [task({ id: 'a1', name: 'useState', start: '2026-11-20', end: '2026-11-25' })] }),
        task({ id: 'b', name: 'Router', start: '2026-12-01', end: '2026-12-02', done: true }),
      ],
    });
    const text = plannerContext([g], cats, today);
    expect(text).toContain('Төрөл "Мэргэжил" (id: work)');
    expect(text).toContain('Зорилго "React сурах"');
    expect(text).toContain('ажил 1/2, дэд ажил 0/1');
    expect(text).toMatch(/Ажил "Hooks".*ХОЦОРСОН/);
    expect(text).toContain('Дэд ажил "useState"');
    expect(text).not.toContain('Router');
  });
  it('says so when there is nothing, and stays within the size limit', () => {
    expect(plannerContext([], [], today)).toBe('Одоогоор зорилго алга.');
    const many = Array.from({ length: 400 }, (_, i) => goal({ id: `g${i}`, name: `Зорилго ${i}`, categoryId: 'work', tasks: [task({ id: `t${i}`, name: 'Урт нэртэй ажил', start: today, end: today })] }));
    expect(plannerContext(many, cats, today).length).toBeLessThan(COACH_LIMITS.contextChars + 50);
  });
});

describe('coachSchema', () => {
  it('requires a reply and an action', () => {
    expect(coachSchema()).toMatchObject({ required: ['reply', 'action'] });
  });
});
