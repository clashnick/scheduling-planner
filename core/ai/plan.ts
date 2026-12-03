import { isISODate, type ISODate, type Task } from '../planner';
import { buildLearningPrompt, promptNote } from './learningPrompt';

/** What we ask the AI for (and the shape its JSON must follow). */
export type AiTask = { name: string; detail?: string; focus?: string; start: string; end: string; subtasks?: AiTask[] };

export const LIMITS = { topTasks: 10, subtasks: 8, depth: 3, name: 120, detail: 300, focus: 300 } as const;

/** When given, every task gets a study-prompt note built from the AI's "focus". */
export type PromptContext = { goal: string; context: string; at: string; parentPath?: string[] };

/** JSON schema sent to Gemini. Three levels, written out (no recursion), all fields required except detail. */
export function planSchema(depth: number = LIMITS.depth): Record<string, unknown> {
  const level = (d: number): Record<string, unknown> => ({
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Short task name in Mongolian (Cyrillic)' },
      detail: { type: 'string', description: 'One short sentence: what exactly to do' },
      focus: { type: 'string', description: 'One sentence: exactly what to learn or practise in this piece (used to write a study prompt)' },
      start: { type: 'string', description: 'YYYY-MM-DD' },
      end: { type: 'string', description: 'YYYY-MM-DD, same day or after start' },
      ...(d > 1 ? { subtasks: { type: 'array', items: level(d - 1) } } : {}),
    },
    required: ['name', 'start', 'end'],
  });
  return { type: 'object', properties: { tasks: { type: 'array', items: level(depth) } }, required: ['tasks'] };
}

const clampDate = (d: ISODate, lo: ISODate, hi: ISODate): ISODate => (d < lo ? lo : d > hi ? hi : d);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/**
 * Turn whatever the AI sent back into valid tasks. AI output is untrusted input:
 *  - not a list / not objects / no name → dropped
 *  - dates that are missing or invalid → the parent's dates; dates outside the parent → pulled inside
 *  - end before start → swapped
 *  - too many tasks or levels → cut (LIMITS)
 *  - duplicate names among siblings (case-insensitive) → dropped
 */
export function normalizePlan(
  raw: unknown, range: { start: ISODate; end: ISODate },
  opts: { newId: () => string; today: ISODate; prompts?: PromptContext },
): Task[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { tasks?: unknown }).tasks) ? (raw as { tasks: unknown[] }).tasks : [];
  const walk = (items: unknown[], lo: ISODate, hi: ISODate, depth: number, max: number, path: string[]): Task[] => {
    const seen = new Set<string>();
    const out: Task[] = [];
    for (const it of items) {
      if (out.length >= max) break;
      if (!it || typeof it !== 'object') continue;
      const r = it as Record<string, unknown>;
      const name = text(r.name, LIMITS.name);
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      let s = typeof r.start === 'string' && isISODate(r.start) ? clampDate(r.start, lo, hi) : lo;
      let e = typeof r.end === 'string' && isISODate(r.end) ? clampDate(r.end, lo, hi) : hi;
      if (e < s) [s, e] = [e, s];
      const here = [...path, name];
      const kids = depth < LIMITS.depth && Array.isArray(r.subtasks) ? walk(r.subtasks, s, e, depth + 1, LIMITS.subtasks, here) : [];
      const detail = text(r.detail, LIMITS.detail);
      const p = opts.prompts;
      const notes = p
        ? [promptNote(buildLearningPrompt({ goal: p.goal, path: here, focus: text(r.focus, LIMITS.focus) || detail, start: s, end: e, context: p.context }), p.at, opts.newId())]
        : [];
      out.push({
        id: opts.newId(), name, detail, start: s, end: e, done: false, doneOn: null,
        createdOn: opts.today, budget: 0, history: [], notes, tasks: kids,
      });
    }
    return out;
  };
  const lo = range.start <= range.end ? range.start : range.end;
  const hi = range.start <= range.end ? range.end : range.start;
  return walk(list, lo, hi, 1, LIMITS.topTasks, opts.prompts?.parentPath ?? []);
}

/** Every id in a tree (for "select all" in the preview). */
export function allIds(tasks: Task[]): string[] {
  return tasks.flatMap((t) => [t.id, ...allIds(t.tasks)]);
}

/** Keep only selected tasks. A parent that is not selected drops its whole branch. */
export function pickSelected(tasks: Task[], selected: ReadonlySet<string>): Task[] {
  return tasks.filter((t) => selected.has(t.id)).map((t) => ({ ...t, tasks: pickSelected(t.tasks, selected) }));
}
