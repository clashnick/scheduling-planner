import { addDays, countBelow, isGoalComplete, isISODate, taskState, type Category, type Goal, type ISODate, type Task } from '../planner';

/**
 * The AI coach chat (v1).
 *  - talks with the user, asks a few questions until it understands what they want to do
 *  - answers questions about the user's own plans (it is sent a short summary of them)
 *  - when it is ready, proposes ONE new goal; the app shows it as a card and creates nothing
 *    until the user confirms. The goal's tasks then come from the plan-goal function as usual.
 * The Edge Function (supabase/functions/coach) carries copies of COACH_SYSTEM and coachSchema();
 * a test keeps them identical (npm run ai:sync).
 */

export type ChatRole = 'user' | 'assistant';
export type ChatMessage = { role: ChatRole; text: string };

/** A goal the coach wants to create. Nothing happens until the user taps confirm. */
export type GoalProposal = { name: string; categoryId: string; start: ISODate; deadline: ISODate; summary: string };
export type CoachTurn = { reply: string; proposal: GoalProposal | null };

export const COACH_LIMITS = { messages: 20, messageChars: 1500, contextChars: 8000, reply: 2000, name: 100, summary: 1200, maxYears: 3 } as const;

export const COACH_SYSTEM = [
  'You are the AI coach inside "Prismatic", a Mongolian goal and schedule planner.',
  'The app has four levels: type (Төрөл) › goal (Зорилго) › task (Ажил) › subtask (Дэд ажил).',
  'Always answer in Mongolian (Cyrillic), short and friendly, like a good coach. Plain text, no markdown tables.',
  'You do two things:',
  '1. Help the user start a new goal. Ask ONE short question at a time until you know: what exactly they want to achieve,',
  '   by when (or how long), their current level, and how much time they can give per day or week. Ask at most 4 questions;',
  '   if the user wants to skip, make sensible assumptions and say what you assumed.',
  '   When you know enough, set action to "create_goal" and fill goal: a clear goal name, the best matching type id,',
  '   start (today unless the user said otherwise), deadline, and summary = everything you learned, written so a planner',
  '   can split it into tasks (level, time per day, focus, constraints). In reply, briefly show the plan idea and ask',
  '   the user to confirm with the button. Never claim the goal is already created.',
  '2. Answer questions about the user\'s existing plans using ONLY the "User\'s plans" section below',
  '   (what is due this week, what is late, how a goal is going, what to do next). If something is not there, say so.',
  '   You cannot change existing goals or tasks yet; if asked, explain that the user can do it in the app for now.',
  'Rules:',
  '- Dates are YYYY-MM-DD. A deadline is after the start, and never in the past.',
  '- Use a type id only from the list you are given; if none fits, use the first one.',
  '- Do not invent goals, tasks, dates or progress that are not in the user\'s plans.',
  '- Stay on planning, learning and productivity; politely steer other topics back.',
  '- action is "none" in every answer that does not propose a new goal.',
].join('\n');

/** JSON shape Gemini must answer with. */
export function coachSchema(): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      reply: { type: 'string', description: 'What to say to the user, in Mongolian (Cyrillic)' },
      action: { type: 'string', enum: ['none', 'create_goal'] },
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
export function normalizeCoach(raw: unknown, opts: { today: ISODate; categoryIds: string[] }): CoachTurn {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const reply = clean(r.reply, COACH_LIMITS.reply) || 'Уучлаарай, ойлгосонгүй. Дахин бичээд үзээрэй.';
  const g = r.action === 'create_goal' && r.goal && typeof r.goal === 'object' ? (r.goal as Record<string, unknown>) : null;
  if (!g || !opts.categoryIds.length) return { reply, proposal: null };
  const name = oneLine(g.name, COACH_LIMITS.name);
  if (!name) return { reply, proposal: null };
  const latest = addDays(opts.today, 365 * COACH_LIMITS.maxYears);
  let start = typeof g.start === 'string' && isISODate(g.start) && g.start >= opts.today && g.start <= latest ? g.start : opts.today;
  let deadline = typeof g.deadline === 'string' && isISODate(g.deadline) ? g.deadline : addDays(start, 30);
  if (deadline < start) [start, deadline] = [deadline >= opts.today ? deadline : opts.today, start];
  if (deadline <= start) deadline = addDays(start, 30);
  if (deadline > latest) deadline = latest;
  const categoryId = typeof g.categoryId === 'string' && opts.categoryIds.includes(g.categoryId) ? g.categoryId : opts.categoryIds[0]!;
  return { reply, proposal: { name, categoryId, start, deadline, summary: clean(g.summary, COACH_LIMITS.summary) } };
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
 * A short plain-text summary of the user's plans for the coach: types, goals with dates and progress,
 * and the open tasks with their state. Finished goals are listed by name only. Cut to COACH_LIMITS.contextChars.
 */
export function plannerContext(goals: readonly Goal[], categories: readonly Category[], today: ISODate): string {
  const lines: string[] = [];
  for (const c of categories) {
    const mine = goals.filter((g) => g.categoryId === c.id);
    lines.push(`Төрөл "${c.name}" (id: ${c.id}): ${mine.length} зорилго`);
    for (const g of mine) {
      if (isGoalComplete(g)) { lines.push(`  ✓ Зорилго "${g.name}" дууссан`); continue; }
      const done = g.tasks.filter((t) => t.done).length;
      const sub = countBelow(g.tasks);
      lines.push(`  Зорилго "${g.name}" ${g.start} → ${g.deadline}; ажил ${done}/${g.tasks.length}, дэд ажил ${sub.done}/${sub.total}`);
      for (const t of g.tasks) {
        if (t.done) continue;
        lines.push(`    - Ажил "${t.name}" ${t.start} → ${t.end} (${stateWord(t, today)})`);
        for (const s of t.tasks) if (!s.done) lines.push(`      · Дэд ажил "${s.name}" ${s.start} → ${s.end} (${stateWord(s, today)})`);
      }
    }
  }
  const text = lines.join('\n') || 'Одоогоор зорилго алга.';
  return text.length > COACH_LIMITS.contextChars ? `${text.slice(0, COACH_LIMITS.contextChars)}\n… (бусад нь багтсангүй)` : text;
}
