import type { Category, Goal, Note, Task } from './types';

export const NOTE_MAX = 2000;

/** Add a note. Blank text is ignored (same list back). */
export function addNote(notes: Note[], text: string, at: string, id: string): Note[] {
  const t = text.trim().slice(0, NOTE_MAX);
  return t ? [...notes, { id, text: t, at }] : notes;
}

/** Change a note's text; blank text deletes it. */
export function editNote(notes: Note[], id: string, text: string, at: string): Note[] {
  const t = text.trim().slice(0, NOTE_MAX);
  if (!t) return removeNote(notes, id);
  return notes.map((n) => (n.id === id && n.text !== t ? { ...n, text: t, edited: at } : n));
}

export function removeNote(notes: Note[], id: string): Note[] {
  return notes.filter((n) => n.id !== id);
}

/** Newest first, for display. */
export const newestFirst = (notes: Note[]) => [...notes].sort((a, b) => b.at.localeCompare(a.at));

/** Notes anywhere below a task list (subtasks at any depth). Used for "notes inside" hints. */
export function notesBelow(tasks: Task[]): number {
  return tasks.reduce((n, t) => n + t.notes.length + notesBelow(t.tasks), 0);
}

/** Data saved before notes existed has no `notes` field: give every type, goal and task an empty list. */
export function withNotes<T extends { goals: Goal[]; categories?: Category[] }>(data: T): T {
  let changed = false;
  const categories = data.categories?.map((c) => {
    if (Array.isArray(c.notes)) return c;
    changed = true;
    return { ...c, notes: [] };
  });
  const fixTask = (t: Task): Task => {
    const tasks = t.tasks.map(fixTask);
    if (Array.isArray(t.notes) && tasks.every((x, i) => x === t.tasks[i])) return t;
    changed = true;
    return { ...t, notes: Array.isArray(t.notes) ? t.notes : [], tasks };
  };
  const goals = data.goals.map((g) => {
    const tasks = g.tasks.map(fixTask);
    if (Array.isArray(g.notes) && tasks.every((x, i) => x === g.tasks[i])) return g;
    changed = true;
    return { ...g, notes: Array.isArray(g.notes) ? g.notes : [], tasks };
  });
  return changed ? { ...data, goals, ...(categories ? { categories } : {}) } : data;
}
