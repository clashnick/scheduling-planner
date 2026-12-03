import { supabase } from '../../adapters/supabase';

export type PlanRequest = {
  goal: string; description: string; start: string; end: string; today: string;
  /** Planning the subtasks of this task (on a task screen). */
  parent?: string;
  /** Names already in the list, so the AI does not repeat them. */
  existing: string[];
};
export type PlanResponse = { tasks: unknown; model: string; used: number; max: number };

/** Ask the plan-goal Edge Function for a draft plan. Throws an Error with a Mongolian message. */
export async function requestPlan(req: PlanRequest): Promise<PlanResponse> {
  if (!supabase) throw new Error('Сервер тохируулагдаагүй байна (.env файл).');
  const { data, error } = await supabase.functions.invoke<PlanResponse>('plan-goal', { body: req });
  if (!error && data) return data;

  const res = (error as { context?: Response } | null)?.context;
  let info: { error?: string; message?: string; max?: number } = {};
  if (res && typeof res.json === 'function') { try { info = await res.clone().json(); } catch { /* not JSON */ } }
  const status = res?.status ?? 0;
  if (status === 429 || info.error === 'quota') throw new Error(`Өнөөдрийн AI хязгаар${info.max ? ` (${info.max})` : ''} дууслаа. Маргааш дахин оролдоно уу.`);
  if (status === 503 || info.error === 'no_key') throw new Error('AI тохируулагдаагүй байна: Supabase дээр GEMINI_API_KEY нууц түлхүүр алга.');
  if (status === 401) throw new Error('Нэвтэрсний дараа AI ашиглах боломжтой.');
  if (status === 404) throw new Error('AI функц (plan-goal) Supabase дээр байршаагүй байна.');
  if (status === 400) throw new Error('Хүсэлт буруу байна. Зорилгын нэр, хугацааг шалгана уу.');
  if (status >= 500) throw new Error('AI одоогоор хариу өгсөнгүй. Түр хүлээгээд дахин оролдоно уу.');
  throw new Error('Интернэт холболтоо шалгана уу.');
}
