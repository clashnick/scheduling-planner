import { supabase } from '../../adapters/supabase';

export type PlanRequest = {
  goal: string; description: string; start: string; end: string; today: string;
  /** Planning the subtasks of this task (on a task screen). */
  parent?: string;
  /** Names already in the list, so the AI does not repeat them. */
  existing: string[];
};
export type PlanResponse = { tasks: unknown; model: string; used: number; max: number };

export type CoachRequest = {
  messages: { role: 'user' | 'assistant'; text: string }[];
  /** Short summary of the user's plans (core/ai plannerContext). */
  context: string;
  today: string;
  categories: { id: string; name: string }[];
};
export type CoachResponse = { reply?: unknown; action?: unknown; goal?: unknown; model: string; used: number; max: number };

/** Call one of our AI Edge Functions. Throws an Error with a Mongolian message the UI can show as is. */
async function invokeAi<T>(fn: 'plan-goal' | 'coach', body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Сервер тохируулагдаагүй байна (.env файл).');
  const { data, error } = await supabase.functions.invoke<T>(fn, { body });
  if (!error && data) return data;

  const res = (error as { context?: Response } | null)?.context;
  let info: { error?: string; message?: string; max?: number } = {};
  if (res && typeof res.json === 'function') { try { info = await res.clone().json(); } catch { /* not JSON */ } }
  const status = res?.status ?? 0;
  const what = fn === 'coach' ? 'AI чатын' : 'AI төлөвлөгөөний';
  if (status === 429 || info.error === 'quota') throw new Error(`Өнөөдрийн ${what} хязгаар${info.max ? ` (${info.max})` : ''} дууслаа. Маргааш дахин оролдоно уу.`);
  if (status === 503 || info.error === 'no_key') throw new Error('AI тохируулагдаагүй байна: Supabase дээр GEMINI_API_KEY нууц түлхүүр алга.');
  if (status === 401) throw new Error('Нэвтэрсний дараа AI ашиглах боломжтой.');
  if (status === 404) throw new Error(`AI функц (${fn}) Supabase дээр байршаагүй байна.`);
  if (status === 400) throw new Error(fn === 'coach' ? 'Хүсэлт буруу байна. Дахин бичээд үзээрэй.' : 'Хүсэлт буруу байна. Зорилгын нэр, хугацааг шалгана уу.');
  if (status >= 500) throw new Error('AI одоогоор хариу өгсөнгүй. Түр хүлээгээд дахин оролдоно уу.');
  throw new Error('Интернэт холболтоо шалгана уу.');
}

/** Ask the plan-goal Edge Function for a draft plan. */
export const requestPlan = (req: PlanRequest) => invokeAi<PlanResponse>('plan-goal', { ...req });

/** Send the chat so far to the coach Edge Function and get its next answer. */
export const requestCoach = (req: CoachRequest) => invokeAi<CoachResponse>('coach', { ...req });

/**
 * Hand-over from the coach to a new goal's screen: the goal page opens the AI planner
 * with this description already filled in and starts it. Read once, then removed.
 */
const AUTOPLAN = 'ai.autoplan.';
export function setAutoPlan(goalId: string, description: string) {
  try { sessionStorage.setItem(AUTOPLAN + goalId, description); } catch { /* private mode: user starts it by hand */ }
}
export function takeAutoPlan(goalId: string): string | null {
  try {
    const v = sessionStorage.getItem(AUTOPLAN + goalId);
    if (v !== null) sessionStorage.removeItem(AUTOPLAN + goalId);
    return v;
  } catch { return null; }
}
