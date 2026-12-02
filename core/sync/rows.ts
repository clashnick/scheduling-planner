import type { Category, Goal, GoalExtension, ISODate, Note, Task, TaskHistoryEntry } from '../planner';

/**
 * The app works with nested trees (goal → tasks → subtasks).
 * The database stores flat rows (one per task, linked by parent_id).
 * These types are the row shapes, using the database column names.
 */
export type CategoryRow = { id: string; name: string; icon: string; color: number; position: number; notes: Note[] };
export type GoalRow = {
  id: string; category_id: string | null; name: string; start_on: ISODate; deadline: ISODate;
  color: number; budget: number; extensions: GoalExtension[]; notes: Note[];
};
export type TaskRow = {
  id: string; goal_id: string; parent_id: string | null; position: number; name: string; detail: string;
  start_on: ISODate; end_on: ISODate; done: boolean; done_on: ISODate | null; created_on: ISODate;
  budget: number; history: TaskHistoryEntry[]; notes: Note[];
};

/** Sync bookkeeping on every row. */
export type Meta = {
  /** When the user made the edit (device clock). Newest wins. */
  changed_at: string;
  /** Set = deleted. Kept so other devices learn about the delete. */
  deleted_at: string | null;
};

export type Flat = { categories: CategoryRow[]; goals: GoalRow[]; tasks: TaskRow[] };
export type TableName = keyof Flat;

export type Change =
  | { table: 'categories'; row: CategoryRow & Meta }
  | { table: 'goals'; row: GoalRow & Meta }
  | { table: 'tasks'; row: TaskRow & Meta };

/** Append-only log entry: what happened, for the friend feed and AI history. */
export type EventRow = {
  client_id: string; goal_id: string | null; task_id: string | null;
  kind: string; data: Record<string, unknown>; at: string;
};

export type PlannerData = { goals: Goal[]; categories: Category[] };
export const EMPTY: PlannerData = { goals: [], categories: [] };

export const keyOf = (c: { table: TableName; row: { id: string } }) => `${c.table}:${c.row.id}`;

/** Tree → rows. Array order becomes `position`. */
export function flatten(data: PlannerData): Flat {
  const tasks: TaskRow[] = [];
  const walk = (list: Task[], goalId: string, parentId: string | null) =>
    list.forEach((t, i) => {
      tasks.push({
        id: t.id, goal_id: goalId, parent_id: parentId, position: i, name: t.name, detail: t.detail,
        start_on: t.start, end_on: t.end, done: t.done, done_on: t.doneOn, created_on: t.createdOn,
        budget: t.budget, history: t.history, notes: t.notes,
      });
      walk(t.tasks, goalId, t.id);
    });
  const goals = data.goals.map((g): GoalRow => {
    walk(g.tasks, g.id, null);
    return {
      id: g.id, category_id: g.categoryId || null, name: g.name, start_on: g.start, deadline: g.deadline,
      color: g.color, budget: g.budget, extensions: g.extensions, notes: g.notes,
    };
  });
  const categories = data.categories.map((c, i): CategoryRow => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, position: i, notes: c.notes }));
  return { categories, goals, tasks };
}

/** Rows → tree. Goals keep the order given; categories and tasks sort by position. */
export function assemble(flat: Flat): PlannerData {
  const byParent = new Map<string, TaskRow[]>();
  for (const t of flat.tasks) {
    const k = t.parent_id ?? `goal:${t.goal_id}`;
    const list = byParent.get(k);
    if (list) list.push(t); else byParent.set(k, [t]);
  }
  const build = (k: string): Task[] =>
    (byParent.get(k) ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((t) => ({
        id: t.id, name: t.name, detail: t.detail, start: t.start_on, end: t.end_on, done: t.done,
        doneOn: t.done_on, createdOn: t.created_on, budget: t.budget, history: t.history, notes: t.notes, tasks: build(t.id),
      }));
  const goals = flat.goals.map((g): Goal => ({
    id: g.id, name: g.name, categoryId: g.category_id ?? '', start: g.start_on, deadline: g.deadline,
    color: g.color, budget: g.budget, extensions: g.extensions, notes: g.notes, tasks: build(`goal:${g.id}`),
  }));
  const categories = flat.categories
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((c): Category => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, notes: c.notes }));
  return { goals, categories };
}

/** Keep only the content columns of a row coming from the server (drops owner_id, updated_at…). */
export function pickRow(table: 'categories', r: Record<string, unknown>): CategoryRow;
export function pickRow(table: 'goals', r: Record<string, unknown>): GoalRow;
export function pickRow(table: 'tasks', r: Record<string, unknown>): TaskRow;
export function pickRow(table: TableName, r: Record<string, unknown>): CategoryRow | GoalRow | TaskRow {
  const s = (k: string) => String(r[k] ?? '');
  const n = (k: string) => Number(r[k] ?? 0);
  const arr = <T>(k: string) => (Array.isArray(r[k]) ? (r[k] as T[]) : []);
  if (table === 'categories') return { id: s('id'), name: s('name'), icon: s('icon'), color: n('color'), position: n('position'), notes: arr('notes') };
  if (table === 'goals') {
    return {
      id: s('id'), category_id: (r.category_id as string | null) ?? null, name: s('name'), start_on: s('start_on'),
      deadline: s('deadline'), color: n('color'), budget: n('budget'), extensions: arr('extensions'), notes: arr('notes'),
    };
  }
  return {
    id: s('id'), goal_id: s('goal_id'), parent_id: (r.parent_id as string | null) ?? null, position: n('position'),
    name: s('name'), detail: s('detail'), start_on: s('start_on'), end_on: s('end_on'), done: Boolean(r.done),
    done_on: (r.done_on as string | null) ?? null, created_on: s('created_on'), budget: n('budget'), history: arr('history'), notes: arr('notes'),
  };
}
