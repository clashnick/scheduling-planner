import { findPath, type Goal } from '../planner';
import { goal, task } from '../planner/fixtures';
import { normalizeChanges, normalizeCoach, type CoachChange, type Ref } from './coach';
import { applyChanges, describeChange } from './coachActions';

const today = '2026-12-04';
let n = 0;
const newId = () => `new${++n}`;

const plans = (): Goal[] => [goal({
  id: 'g1', name: 'React сурах', start: '2026-12-01', deadline: '2027-01-31',
  tasks: [
    task({ id: 'a', name: 'Hooks', start: '2026-12-01', end: '2026-12-10', tasks: [task({ id: 'a1', name: 'useState', start: '2026-12-01', end: '2026-12-05' })] }),
    task({ id: 'b', name: 'Router', start: '2026-12-11', end: '2026-12-20' }),
    task({ id: 'c', name: 'Testing', start: '2026-12-21', end: '2026-12-31', done: true, doneOn: '2026-12-03' }),
  ],
})];
const refs: Record<string, Ref> = { G1: { goalId: 'g1' }, T1: { goalId: 'g1', taskId: 'a' }, T2: { goalId: 'g1', taskId: 'a1' }, T3: { goalId: 'g1', taskId: 'b' }, T4: { goalId: 'g1', taskId: 'c' } };
const t = (gs: Goal[], id: string) => findPath(gs[0]!.tasks, id)!.at(-1)!;

describe('normalizeChanges', () => {
  it('turns handles into ids, accepting [T1] / t1', () => {
    expect(normalizeChanges([{ op: 'complete', ref: '[T1]' }, { op: 'reopen', ref: 't4' }], refs)).toEqual([
      { op: 'complete', goalId: 'g1', taskId: 'a' },
      { op: 'reopen', goalId: 'g1', taskId: 'c' },
    ]);
  });
  it('drops unknown handles, goals where a task is needed, missing names or dates, and duplicates', () => {
    expect(normalizeChanges([
      { op: 'complete', ref: 'T99' },
      { op: 'complete', ref: 'G1' },
      { op: 'postpone', ref: 'T3', newEnd: 'next week' },
      { op: 'add_task', ref: 'G1', name: '  ' },
      { op: 'delete', ref: 'T1' },
      { op: 'complete', ref: 'T3' }, { op: 'complete', ref: 'T3' },
    ], refs)).toEqual([{ op: 'complete', goalId: 'g1', taskId: 'b' }]);
  });
  it('fills a default reason for a postpone and keeps add_task dates optional', () => {
    const [p, a] = normalizeChanges([{ op: 'postpone', ref: 'T3', newEnd: '2026-12-25' }, { op: 'add_task', ref: 'T1', name: 'useEffect', start: 'x' }], refs);
    expect(p).toEqual({ op: 'postpone', goalId: 'g1', taskId: 'b', newEnd: '2026-12-25', reason: 'AI туслахаар хойшлуулсан' });
    expect(a).toEqual({ op: 'add_task', goalId: 'g1', parentTaskId: 'a', name: 'useEffect', detail: '', start: null, end: null });
  });
  it('is what normalizeCoach returns for action "change"', () => {
    const turn = normalizeCoach({ reply: 'Батлах уу?', action: 'change', changes: [{ op: 'complete', ref: 'T2' }] }, { today, categoryIds: ['work'], refs });
    expect(turn).toEqual({ reply: 'Батлах уу?', proposal: null, changes: [{ op: 'complete', goalId: 'g1', taskId: 'a1' }] });
  });
  it('never returns more than 10 changes and ignores non-lists', () => {
    expect(normalizeChanges(Array.from({ length: 30 }, () => ({ op: 'add_task', ref: 'G1', name: `X${Math.random()}` })), refs)).toHaveLength(10);
    expect(normalizeChanges('complete T1', refs)).toEqual([]);
  });
});

describe('applyChanges', () => {
  it('completes and reopens tasks and subtasks', () => {
    const { goals, results } = applyChanges(plans(), [
      { op: 'complete', goalId: 'g1', taskId: 'a1' },
      { op: 'reopen', goalId: 'g1', taskId: 'c' },
    ], today, newId);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(t(goals, 'a1')).toMatchObject({ done: true, doneOn: today });
    expect(t(goals, 'c')).toMatchObject({ done: false, doneOn: null });
  });
  it('reports, and skips, a change that no longer fits while applying the rest', () => {
    const { goals, results } = applyChanges(plans(), [
      { op: 'complete', goalId: 'g1', taskId: 'c' },
      { op: 'complete', goalId: 'g1', taskId: 'zzz' },
      { op: 'complete', goalId: 'g1', taskId: 'b' },
    ], today, newId);
    expect(results.map((r) => r.ok)).toEqual([false, false, true]);
    expect(results[0]!.text).toMatch(/аль хэдийн дууссан/);
    expect(results[1]!.text).toMatch(/олдсонгүй/);
    expect(t(goals, 'b').done).toBe(true);
  });
  it('postpones with the usual cascade and history', () => {
    const { goals, results } = applyChanges(plans(), [{ op: 'postpone', goalId: 'g1', taskId: 'a', newEnd: '2026-12-13', reason: 'Ажил ихтэй' }], today, newId);
    expect(results[0]!.ok).toBe(true);
    expect(t(goals, 'a').end).toBe('2026-12-13');
    expect(t(goals, 'a').history[0]).toMatchObject({ type: 'postpone', reason: 'Ажил ихтэй', days: 3 });
    expect(t(goals, 'b')).toMatchObject({ start: '2026-12-14', end: '2026-12-23' }); // moved along
    expect(t(goals, 'c').start).toBe('2026-12-21'); // done: stays
  });
  it('postpones a subtask inside its parent task, and refuses an earlier date or a finished task', () => {
    const ok = applyChanges(plans(), [{ op: 'postpone', goalId: 'g1', taskId: 'a1', newEnd: '2026-12-07', reason: 'x' }], today, newId);
    expect(t(ok.goals, 'a1').end).toBe('2026-12-07');
    const bad = applyChanges(plans(), [
      { op: 'postpone', goalId: 'g1', taskId: 'b', newEnd: '2026-12-15', reason: 'x' },
      { op: 'postpone', goalId: 'g1', taskId: 'c', newEnd: '2027-01-15', reason: 'x' },
    ], today, newId);
    expect(bad.results.map((r) => r.ok)).toEqual([false, false]);
  });
  it('adds a task under a goal and a subtask under a task, with dates kept inside the parent and a study prompt', () => {
    const changes: CoachChange[] = [
      { op: 'add_task', goalId: 'g1', parentTaskId: null, name: 'Context API', detail: 'useContext', start: null, end: null },
      { op: 'add_task', goalId: 'g1', parentTaskId: 'a', name: 'useEffect', detail: '', start: '2026-11-01', end: '2027-05-01' },
    ];
    const { goals, results } = applyChanges(plans(), changes, today, newId);
    expect(results.every((r) => r.ok)).toBe(true);
    const top = goals[0]!.tasks.at(-1)!;
    expect(top).toMatchObject({ name: 'Context API', start: today, end: '2027-01-31', done: false });
    expect(top.notes[0]!.kind).toBe('prompt');
    const sub = t(goals, 'a').tasks.at(-1)!;
    expect(sub).toMatchObject({ name: 'useEffect', start: '2026-12-01', end: '2026-12-10' });
  });
  it('refuses a duplicate name among siblings', () => {
    const { results } = applyChanges(plans(), [{ op: 'add_task', goalId: 'g1', parentTaskId: null, name: 'router', detail: '', start: null, end: null }], today, newId);
    expect(results[0]).toMatchObject({ ok: false });
  });
  it('describes changes for the confirmation card', () => {
    const gs = plans();
    expect(describeChange(gs, { op: 'complete', goalId: 'g1', taskId: 'a1' })).toBe('«useState» — дууссан болгох');
    expect(describeChange(gs, { op: 'postpone', goalId: 'g1', taskId: 'b', newEnd: '2026-12-27', reason: 'Өвчтэй' })).toBe('«Router» — 12/20 → 12/27 хүртэл хойшлуулах (Өвчтэй)');
    expect(describeChange(gs, { op: 'add_task', goalId: 'g1', parentTaskId: 'a', name: 'useMemo', detail: '', start: null, end: null })).toBe('«Hooks» дотор шинэ дэд ажил «useMemo» нэмэх');
  });
});
