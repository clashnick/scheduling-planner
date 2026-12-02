import { addNote, editNote, newestFirst, notesBelow, removeNote, withNotes } from './notes';
import { goal, task } from './fixtures';
import type { Goal } from './types';

const A = '2026-12-01T09:00:00.000Z';
const B = '2026-12-01T10:00:00.000Z';

describe('notes', () => {
  it('adds trimmed notes and ignores blanks', () => {
    const one = addNote([], '  Listening 2-р хэсэг хэцүү  ', A, 'n1');
    expect(one).toEqual([{ id: 'n1', text: 'Listening 2-р хэсэг хэцүү', at: A }]);
    expect(addNote(one, '   ', B, 'n2')).toBe(one);
  });
  it('edits mark the time; unchanged text stays as is; blank edit deletes', () => {
    const list = addNote([], 'a', A, 'n1');
    expect(editNote(list, 'n1', 'b', B)[0]).toEqual({ id: 'n1', text: 'b', at: A, edited: B });
    expect(editNote(list, 'n1', 'a', B)[0]).toBe(list[0]);
    expect(editNote(list, 'n1', '  ', B)).toEqual([]);
  });
  it('removes and sorts newest first', () => {
    const list = addNote(addNote([], 'old', A, 'n1'), 'new', B, 'n2');
    expect(newestFirst(list).map((n) => n.id)).toEqual(['n2', 'n1']);
    expect(removeNote(list, 'n1').map((n) => n.id)).toEqual(['n2']);
  });
  it('counts notes in subtasks at any depth', () => {
    const t = task({ id: 't', start: '2026-12-01', end: '2026-12-05', notes: [{ id: 'x', text: 'x', at: A }],
      tasks: [task({ id: 's', start: '2026-12-01', end: '2026-12-02', notes: [{ id: 'y', text: 'y', at: A }, { id: 'z', text: 'z', at: A }] })] });
    expect(notesBelow([t])).toBe(3);
    expect(notesBelow(t.tasks)).toBe(2);
  });
  it('withNotes fills missing lists on old data and leaves new data untouched', () => {
    const old = { goals: [{ ...goal({ id: 'g', tasks: [task({ id: 't', start: '2026-12-01', end: '2026-12-02' })] }) }] };
    const stripped = JSON.parse(JSON.stringify(old, (k, v) => (k === 'notes' ? undefined : v))) as { goals: Goal[] };
    const fixed = withNotes(stripped);
    expect(fixed.goals[0]!.notes).toEqual([]);
    expect(fixed.goals[0]!.tasks[0]!.notes).toEqual([]);
    expect(withNotes(fixed)).toBe(fixed);
  });
  it('withNotes also fills types', () => {
    const d = { goals: [] as Goal[], categories: [{ id: 'c', name: 'Ажил', icon: 'star', color: 0 }] as never[] };
    const fixed = withNotes(d) as unknown as { categories: { notes: unknown[] }[] };
    expect(fixed.categories[0]!.notes).toEqual([]);
  });
});
