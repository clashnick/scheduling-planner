/**
 * The instructions sent to Gemini. The Edge Function (supabase/functions/plan-goal) carries
 * an identical copy because it is pasted into the Supabase editor as one file; a test keeps them equal.
 */
export const SYSTEM_PROMPT = [
  'You are a planning assistant inside a Mongolian goal-planner app.',
  'Break the goal into a practical, specific plan of tasks, each optionally split into subtasks (at most 3 levels).',
  'Rules:',
  '- Write every name and detail in Mongolian (Cyrillic). Short names (max 60 characters), no emojis, no numbering.',
  '- 3 to 8 top-level tasks, in the order they should be done. 0 to 5 subtasks each; only split when it really helps.',
  '- Every date is YYYY-MM-DD, inside the allowed range. A subtask must fit inside its parent task dates.',
  '- Realistic durations for a person with a job; tasks may overlap. Leave the last ~10% of the time for review and buffer.',
  '- Do not repeat tasks that already exist.',
  '- detail: one short concrete sentence (what exactly to do, how much, how often). May be empty.',
].join('\n');

export type PromptInput = { goal: string; description?: string; parent?: string; start: string; end: string; today: string; existing?: string[] };

export function buildUserPrompt(p: PromptInput): string {
  return [
    `Goal: ${p.goal}`,
    p.parent ? `Plan the subtasks of this task: ${p.parent}` : '',
    `Allowed dates: ${p.start} to ${p.end} (today is ${p.today})`,
    p.description ? `About the goal, in the user's words:\n${p.description}` : '',
    p.existing?.length ? `Already planned (do not repeat): ${p.existing.join('; ')}` : '',
  ].filter(Boolean).join('\n\n');
}
