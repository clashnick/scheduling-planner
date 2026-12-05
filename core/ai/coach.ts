import { addDays, countBelow, isGoalComplete, isISODate, taskState, type Category, type Goal, type ISODate, type Task } from '../planner';

/**
 * The AI coach chat (v1).
 *  - talks with the user, asks a few questions until it understands what they want to do
 *  - answers questions about the user's own plans (it is sent a short summary of them)
 *  - when it is ready, proposes ONE new goal; the app shows it as a card and creates nothing
 *    until the user confirms. The goal's tasks then come from the plan-goal function as usual.
 *  - changes existing plans (finish, reopen, postpone, add a task): again only a card until the user confirms.
 *    The AI sees short handles (G1, T3) instead of ids; refs maps them back (see plannerContext).
 * The Edge Function (supabase/functions/coach) carries copies of COACH_SYSTEM and coachSchema();
 * a test keeps them identical (npm run ai:sync).
 */

export type ChatRole = 'user' | 'assistant';
export type ChatMessage = { role: ChatRole; text: string };

/** A goal the coach wants to create. Nothing happens until the user taps confirm. */
export type GoalProposal = { name: string; categoryId: string; start: ISODate; deadline: ISODate; summary: string };
/** A change to existing plans, already resolved from the AI's handles to real ids. Applied only after confirm (coachActions.ts). */
export type CoachChange =
  | { op: 'complete' | 'reopen'; goalId: string; taskId: string }
  | { op: 'postpone'; goalId: string; taskId: string; newEnd: ISODate; reason: string }
  | { op: 'add_task'; goalId: string; parentTaskId: string | null; name: string; detail: string; start: ISODate | null; end: ISODate | null };
export type CoachTurn = { reply: string; proposal: GoalProposal | null; changes: CoachChange[] };

/** What a handle in the context points at. */
export type Ref = { goalId: string; taskId?: string };
export type PlannerContext = { text: string; refs: Record<string, Ref> };

export const COACH_LIMITS = { messages: 20, messageChars: 1500, contextChars: 9000, reply: 2000, name: 100, summary: 1200, maxYears: 3, changes: 10, reason: 300 } as const;

export const COACH_SYSTEM = [
  'You are the AI coach inside "Prismatic", a Mongolian goal and schedule planner.',
  'The app has four levels: type (Төрөл) › goal (Зорилго) › task (Ажил) › subtask (Дэд ажил).',
  'Always answer in Mongolian (Cyrillic), short and friendly, like a good coach. Plain text, no markdown tables.',
  'You do three things:',
  '1. Help the user start a new goal. Ask ONE short question at a time until you know: what exactly they want to achieve,',
  '   by when (or how long), their current level, and how much time they can give per day or week. Ask at most 4 questions;',
  '   if the user wants to skip, make sensible assumptions and say what you assumed.',
  '   When you know enough, set action to "create_goal" and fill goal: a clear goal name, the best matching type id,',
  '   start (today unless the user said otherwise), deadline, and summary = everything you learned, written so a planner',
  '   can split it into tasks (level, time per day, focus, constraints). In reply, briefly show the plan idea and ask',
  '   the user to confirm with the button. Never claim the goal is already created.',
  '2. Answer questions about the user\'s existing plans using ONLY the "User\'s plans" section below',
  '   (what is due this week, what is late, how a goal is going, what to do next). If something is not there, say so.',
  '3. Change existing plans when the user asks: mark a task or subtask done ("complete"), undo that ("reopen"),',
  '   postpone it to a later end date ("postpone", with newEnd and a short reason from the user), or add a task under a goal',
  '   or a subtask under a task ("add_task": ref = the goal or the parent task, name, optional detail/start/end).',
  '   Refer to goals and tasks ONLY by their handle in square brackets from the plans, e.g. ref "T3" or "G1".',
  '   Set action to "change" and list every change in changes. In reply, say in one short line what will change and ask',
  '   the user to confirm with the button. Never claim it is already done. If you are not sure which task is meant, ask.',
  '   Deleting, renaming and editing budgets are not possible from the chat yet; say so.',
  'Rules:',
  '- Dates are YYYY-MM-DD. A deadline is after the start, and never in the past.',
  '- Use a type id only from the list you are given; if none fits, use the first one.',
  '- Do not invent goals, tasks, dates or progress that are not in the user\'s plans.',
  '- Stay on planning, learning and productivity; politely steer other topics back.',
  '- Postponing only moves the end date later. Finished tasks cannot be postponed (reopen first).',
  '- action is "none" in every answer that neither proposes a goal nor changes anything.',
].join('\n');

/** JSON shape Gemini must answer with. */
export function coachSchema(): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      reply: { type: 'string', description: 'What to say to the user, in Mongolian (Cyrillic)' },
      action: { type: 'string', enum: ['none', 'create_goal', 'change'] },
      goal: {
        type: 'object',
        description: 'Only when action is create_goal',
        properties: {
          name: { type: 'string', description: 'Goal name in Mongolian, max 60 characters' },
          categoryId: { type: 'string', description: 'One of the given type ids' },
          start: { type: 'string', description: 'YYYY-MM-DD' },
          deadline: { type: 'string', description: 'YYYY-MM-DD, after start' },
          summary: { type: 'string', description: 'Everything learned in the chat, for the task planner' },
        },
        required: ['name', 'categoryId', 'start', 'deadline', 'summary'],
      },
      changes: {
        type: 'array',
        description: 'Only when action is change',
        items: {
          type: 'object',
          properties: {
            op: { type: 'string', enum: ['complete', 'reopen', 'postpone', 'add_task'] },
            ref: { type: 'string', description: 'Handle from the plans, e.g. T3 (a task) or G1 (a goal, only for add_task)' },
            newEnd: { type: 'string', description: 'postpone: new end date YYYY-MM-DD, later than the current end' },
            reason: { type: 'string', description: 'postpone: why, in Mongolian' },
            name: { type: 'string', description: 'add_task: name in Mongolian' },
            detail: { type: 'string', description: 'add_task: one short sentence, optional' },
            start: { type: 'string', description: 'add_task: YYYY-MM-DD, optional' },
            end: { type: 'string', description: 'add_task: YYYY-MM-DD, optional' },
          },
          required: ['op', 'ref'],
        },
      },
    },
    required: ['reply', 'action'],
  };
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneLine = (v: unknown, max: number) => clean(v, 10_000).replace(/\s+/g, ' ').slice(0, max);

/**
 * Turn the AI's answer into something safe to show. AI output is untrusted:
 *  - no usable reply → a fallback sentence
 *  - a proposal with no name → dropped
 *  - unknown type → the first type; bad or past dates → fixed (start today, deadline +30 days, at most 3 years ahead)
 */
export function normalizeCoach(raw: unknown, opts: { today: ISODate; categoryIds: string[]; refs?: Record<string, Ref> }): CoachTurn {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const reply = clean(r.reply, COACH_LIMITS.reply) || 'Уучлаарай, ойлгосонгүй. Дахин бичээд үзээрэй.';
  if (r.action === 'change') return { reply, proposal: null, changes: normalizeChanges(r.changes, opts.refs ?? {}) };
  const g = r.action === 'create_goal' && r.goal && typeof r.goal === 'object' ? (r.goal as Record<string, unknown>) : null;
  if (!g || !opts.categoryIds.length) return { reply, proposal: null, changes: [] };
  const name = oneLine(g.name, COACH_LIMITS.name);
  if (!name) return { reply, proposal: null, changes: [] };
  const latest = addDays(opts.today, 365 * COACH_LIMITS.maxYears);
  let start = typeof g.start === 'string' && isISODate(g.start) && g.start >= opts.today && g.start <= latest ? g.start : opts.today;
  let deadline = typeof g.deadline === 'string' && isISODate(g.deadline) ? g.deadline : addDays(start, 30);
  if (deadline < start) [start, deadline] = [deadline >= opts.today ? deadline : opts.today, start];
  if (deadline <= start) deadline = addDays(start, 30);
  if (deadline > latest) deadline = latest;
  const categoryId = typeof g.categoryId === 'string' && opts.categoryIds.includes(g.categoryId) ? g.categoryId : opts.categoryIds[0]!;
  return { reply, proposal: { name, categoryId, start, deadline, summary: clean(g.summary, COACH_LIMITS.summary) }, changes: [] };
}

const handle = (v: unknown) => (typeof v === 'string' ? v.replace(/[\[\]\s]/g, '').toUpperCase() : '');
const isoOrNull = (v: unknown) => (typeof v === 'string' && isISODate(v.trim()) ? v.trim() : null);

/**
 * The AI's change list → changes on real ids. Unknown handles, a goal where a task is needed,
 * a missing name or date → that change is dropped. Same change twice → once. At most COACH_LIMITS.changes.
 */
export function normalizeChanges(raw: unknown, refs: Record<string, Ref>): CoachChange[] {
  if (!Array.isArray(raw)) return [];
  const out: CoachChange[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= COACH_LIMITS.changes) break;
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const ref = refs[handle(c.ref)];
    if (!ref) continue;
    let change: CoachChange | null = null;
    if ((c.op === 'complete' || c.op === 'reopen') && ref.taskId) {
      change = { op: c.op, goalId: ref.goalId, taskId: ref.taskId };
    } else if (c.op === 'postpone' && ref.taskId) {
      const newEnd = isoOrNull(c.newEnd);
      if (newEnd) change = { op: 'postpone', goalId: ref.goalId, taskId: ref.taskId, newEnd, reason: oneLine(c.reason, COACH_LIMITS.reason) || 'AI туслахаар хойшлуулсан' };
    } else if (c.op === 'add_task') {
      const name = oneLine(c.name, COACH_LIMITS.name);
      if (name) change = { op: 'add_task', goalId: ref.goalId, parentTaskId: ref.taskId ?? null, name, detail: oneLine(c.detail, 300), start: isoOrNull(c.start), end: isoOrNull(c.end) };
    }
    if (!change) continue;
    const key = JSON.stringify(change);
    if (seen.has(key)) continue;
    seen.add(key); out.push(change);
  }
  return out;
}

/** Keep the request small: the last N messages, each cut to a safe length, starting with the user. */
export function trimHistory(messages: readonly ChatMessage[]): ChatMessage[] {
  const last = messages.slice(-COACH_LIMITS.messages).map((m) => ({ role: m.role, text: m.text.slice(0, COACH_LIMITS.messageChars) }));
  while (last.length && last[0]!.role !== 'user') last.shift();
  return last;
}

const stateWord = (t: Task, today: ISODate) => {
  if (t.done) return 'дууссан';
  const s = taskState(t, today);
  return s === 'late' ? 'ХОЦОРСОН' : s === 'soon' ? 'дөхсөн' : s === 'wait' ? 'эхлээгүй' : 'явж байна';
};

/**
 * A short plain-text summary of the user's plans for the coach: types, goals with dates and progress, and tasks with
 * their state. Every goal and task gets a short handle (G1, T1, T2…) the AI uses to refer to it; refs maps them back.
 * Finished goals are listed by name only. The text is cut to COACH_LIMITS.contextChars (handles past the cut are dropped).
 */
export function plannerContext(goals: readonly Goal[], categories: readonly Category[], today: ISODate): PlannerContext {
  const lines: string[] = [];
  const refs: Record<string, Ref> = {};
  let g = 0, t = 0;
  const taskLines = (goalId: string, tasks: readonly Task[], depth: number) => {
    for (const x of tasks) {
      const h = `T${++t}`;
      refs[h] = { goalId, taskId: x.id };
      const label = depth === 0 ? 'Ажил' : 'Дэд ажил';
      lines.push(`${'  '.repeat(depth + 2)}- [${h}] ${label} "${x.name}" ${x.start} → ${x.end} (${stateWord(x, today)})`);
      if (x.tasks.length) taskLines(goalId, x.tasks, depth + 1);
    }
  };
  for (const c of categories) {
    const mine = goals.filter((x) => x.categoryId === c.id);
    lines.push(`Төрөл "${c.name}" (id: ${c.id}): ${mine.length} зорилго`);
    for (const goal of mine) {
      const h = `G${++g}`;
      refs[h] = { goalId: goal.id };
      if (isGoalComplete(goal)) { lines.push(`  [${h}] ✓ Зорилго "${goal.name}" дууссан`); continue; }
      const done = goal.tasks.filter((x) => x.done).length;
      const sub = countBelow(goal.tasks);
      lines.push(`  [${h}] Зорилго "${goal.name}" ${goal.start} → ${goal.deadline}; ажил ${done}/${goal.tasks.length}, дэд ажил ${sub.done}/${sub.total}`);
      taskLines(goal.id, goal.tasks, 0);
    }
  }
  let text = lines.join('\n') || 'Одоогоор зорилго алга.';
  if (text.length > COACH_LIMITS.contextChars) {
    text = `${text.slice(0, COACH_LIMITS.contextChars)}\n… (бусад нь багтсангүй)`;
    for (const h of Object.keys(refs)) if (!text.includes(`[${h}]`)) delete refs[h];
  }
  return { text, refs };
}
