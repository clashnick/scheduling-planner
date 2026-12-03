import { task } from '../planner/fixtures';
import { normalizePlan } from './plan';
import { buildLearningPrompt, hasPrompt, promptForTask } from './learningPrompt';

const base = { goal: 'IELTS 7.0 авах', path: ['Writing сайжруулах', 'Task 2 essay бүтэц'], focus: 'Оршил, үндсэн 2 догол, дүгнэлтийн бүтэц', start: '2026-12-10', end: '2026-12-23' };

describe('study prompt', () => {
  const p = buildLearningPrompt({ ...base, context: 'Одоо 5.5, өдөрт 1 цаг' });
  it('names the task, the goal, the path, the focus, the dates and the person', () => {
    for (const s of ['«Task 2 essay бүтэц»', 'IELTS 7.0 авах', 'Writing сайжруулах › Task 2 essay бүтэц', 'Оршил, үндсэн 2 догол', '2026-12-10 – 2026-12-23 (14 хоног)', 'Одоо 5.5, өдөрт 1 цаг']) {
      expect(p).toContain(s);
    }
  });
  it('always asks for the four parts, in Mongolian, and warns against made-up links', () => {
    for (const s of ['Монгол хэлээр', '1. Онол', '2. Практик', 'YouTube', 'Холбоос таамаглаж зохиож болохгүй', '3. Хуваарь — эдгээрийг 14 хоногт', '4. Гол санаанууд']) {
      expect(p).toContain(s);
    }
  });
  it('leaves out empty lines for missing focus, context and single-level path', () => {
    const q = buildLearningPrompt({ ...base, path: ['Сонсгол'], focus: ' ', context: '' });
    expect(q).not.toContain('Яг юу сурах');
    expect(q).not.toContain('Миний тухай');
    expect(q).not.toContain('Энэ хэсэг');
    expect(q).not.toMatch(/\n\n\n/);
  });
  it('the conditions list has no blank lines inside it, whatever is missing', () => {
    for (const q of [buildLearningPrompt({ ...base, path: ['Сонсгол'] }), buildLearningPrompt({ ...base, focus: '' }), buildLearningPrompt({ ...base, context: 'x' })]) {
      const block = q.split('Нөхцөл:\n')[1]!.split('\n\n')[0]!;
      expect(block.split('\n').every((l) => l.startsWith('- '))).toBe(true);
    }
  });
  it('works for a task the user made (focus = its detail)', () => {
    const t = task({ id: 't', name: 'Сонсгол', detail: 'Part 3 дасгал', start: '2026-12-01', end: '2026-12-01' });
    const q = promptForTask('IELTS', [t]);
    expect(q).toContain('Part 3 дасгал');
    expect(q).toContain('(1 хоног)');
  });
});

describe('AI plan with prompts', () => {
  let n = 0;
  const tasks = normalizePlan({ tasks: [
    { name: 'Writing сайжруулах', focus: 'Essay бичих ур чадвар', start: '2026-12-10', end: '2027-01-31', subtasks: [{ name: 'Task 2 essay бүтэц', detail: 'Бүтэц цээжлэх', start: '2026-12-10', end: '2026-12-23' }] },
  ] }, { start: '2026-12-01', end: '2027-03-01' }, { newId: () => `id${++n}`, today: '2026-12-03', prompts: { goal: 'IELTS 7.0 авах', context: 'өдөрт 1 цаг', at: '2026-12-03T09:00:00.000Z' } });

  it('every task and subtask gets exactly one prompt note', () => {
    const all = [tasks[0]!, tasks[0]!.tasks[0]!];
    expect(all.every((t) => t.notes.length === 1 && hasPrompt(t.notes))).toBe(true);
    expect(tasks[0]!.notes[0]).toMatchObject({ kind: 'prompt', at: '2026-12-03T09:00:00.000Z' });
  });
  it('uses the focus, else the detail; the subtask prompt carries the full path', () => {
    expect(tasks[0]!.notes[0]!.text).toContain('Essay бичих ур чадвар');
    const sub = tasks[0]!.tasks[0]!.notes[0]!.text;
    expect(sub).toContain('Бүтэц цээжлэх');
    expect(sub).toContain('Writing сайжруулах › Task 2 essay бүтэц');
  });
  it('a subtask plan on a task screen starts the path at that task', () => {
    const [t] = normalizePlan([{ name: 'Test 1' }], { start: '2026-12-01', end: '2026-12-05' },
      { newId: () => `x${++n}`, today: '2026-12-03', prompts: { goal: 'IELTS', context: '', at: 'now', parentPath: ['Сонсгол'] } });
    expect(t!.notes[0]!.text).toContain('Сонсгол › Test 1');
  });
  it('without the prompts option, no notes are added', () => {
    expect(normalizePlan([{ name: 'X' }], { start: '2026-12-01', end: '2026-12-05' }, { newId: () => 'y', today: '2026-12-03' })[0]!.notes).toEqual([]);
  });
});
