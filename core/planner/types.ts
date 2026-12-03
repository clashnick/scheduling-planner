/** Calendar date as 'YYYY-MM-DD'. Dates have no time of day and no timezone. */
export type ISODate = string;

export type Result<T, E extends string = string> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export type PostponeEntry = {
  type: 'postpone';
  on: ISODate;
  fromEnd: ISODate;
  toEnd: ISODate;
  days: number;
  reason: string;
};

/** Written on a task that moved because an earlier task was postponed. */
export type ShiftEntry = {
  type: 'shift';
  on: ISODate;
  causeTaskId: string;
  days: number;
  fromStart: ISODate;
  fromEnd: ISODate;
  toStart: ISODate;
  toEnd: ISODate;
};

export type TaskHistoryEntry = PostponeEntry | ShiftEntry;

/**
 * A dated note on a goal or task. `at` / `edited` are full timestamps (ISO).
 * kind 'prompt' = a ready-to-use study prompt for ChatGPT / Claude / Gemini (shown with Copy and Share).
 */
export type Note = { id: string; text: string; at: string; edited?: string; kind?: 'prompt' };

export type Task = {
  id: string;
  name: string;
  detail: string;
  start: ISODate;
  end: ISODate;
  done: boolean;
  doneOn: ISODate | null;
  createdOn: ISODate;
  /** Budget in whole tugriks. 0 = not set. */
  budget: number;
  history: TaskHistoryEntry[];
  /** Running notes, oldest first. */
  notes: Note[];
  /** Subtasks. A task works like a small goal: its own tasks, timeline and budget. */
  tasks: Task[];
};

/**
 * Anything that holds tasks: a goal, or a task holding subtasks.
 * For a task, `deadline` is its end date.
 */
export type Container = { tasks: Task[]; deadline: ISODate; budget: number };

export type GoalExtension = {
  on: ISODate;
  fromDeadline: ISODate;
  toDeadline: ISODate;
  days: number;
  reason: string;
};

/**
 * A user-made type that groups goals: Мэргэжил, Хувийн, Freelance…
 * It has no dates; it only collects goals. Subtasks follow their goal's type.
 */
export type Category = {
  id: string;
  name: string;
  /** One name from CATEGORY_ICONS. */
  icon: string;
  /** Palette slot 0..5. */
  color: number;
  /** Running notes, oldest first. */
  notes: Note[];
};

export type Goal = {
  id: string;
  name: string;
  categoryId: string;
  /** First day of the goal. "From today" goals start on the day they were created. */
  start: ISODate;
  deadline: ISODate;
  /** Palette slot 0..5, picked by the UI. */
  color: number;
  /** Budget in whole tugriks. 0 = not set. */
  budget: number;
  tasks: Task[];
  extensions: GoalExtension[];
  /** Running notes, oldest first. */
  notes: Note[];
};
