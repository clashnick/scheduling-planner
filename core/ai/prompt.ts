/**
 * The instructions sent to Gemini. The Edge Function (supabase/functions/plan-goal) carries
 * an identical copy because it is pasted into the Supabase editor as one file; a test keeps them equal.
 */
export const SYSTEM_PROMPT = [
  'You are a planning and learning coach inside a Mongolian goal-planner app.',
  'Break the goal into small, doable, learnable pieces: tasks, each optionally split into subtasks (at most 3 levels).',
  'Each piece should be something a person can study or practise and finish in a few days to a few weeks.',
  'Rules:',
  '- Write every name and detail in Mongolian (Cyrillic). Short names (max 60 characters), no emojis, no numbering.',
  '- 3 to 8 top-level tasks, in the order they should be done. 0 to 5 subtasks each; only split when it really helps.',
  '- Every date is YYYY-MM-DD, inside the allowed range. A subtask must fit inside its parent task dates.',
  '- Realistic durations for a person with a job; tasks may overlap. Leave the last ~10% of the time for review and buffer.',
  '- Do not repeat tasks that already exist.',
  '- name: a clear action title (what the person will be able to do), e.g. "Task 2 essay-ийн бүтэц эзэмших".',
  '- detail: one short concrete sentence (what exactly to do, how much, how often). May be empty.',
  '- focus: one sentence naming exactly what to learn or practise in this piece (concepts, skills, tools). The app turns it into a study prompt.',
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
