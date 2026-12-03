// Supabase Edge Function: plan-goal
// Turns a goal description into a draft task tree using Google Gemini (free tier).
//
// Setup (Supabase dashboard):
//   Edge Functions → Secrets:  GEMINI_API_KEY = <your key from aistudio.google.com>   (never put it in the app)
//   optional:                   GEMINI_MODELS  = gemini-3.8-flash,gemini-3.5-flash-lite (tried in order)
//                               AI_DAILY_LIMIT = 20
//   Edge Functions → Deploy a new function → Via Editor → name it  plan-goal  → paste this file → Deploy
//
// Request  (POST, signed-in user):  { goal, description, start, end, today, parent?, existing? }
// Response: { tasks: [...], model, used, max }   errors: { error, message }
//
// The app checks and cleans every answer again (core/ai/plan.ts normalizePlan): AI output is untrusted.

const MODELS = (Deno.env.get('GEMINI_MODELS') ?? 'gemini-3.8-flash,gemini-3.5-flash-lite')
  .split(',').map((s) => s.trim()).filter(Boolean);
const DAILY = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 20);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Same schema as planSchema() in core/ai/plan.ts (a test keeps them identical).
const SCHEMA = /*SCHEMA*/ {"type":"object","properties":{"tasks":{"type":"array","items":{"type":"object","properties":{"name":{"type":"string","description":"Short task name in Mongolian (Cyrillic)"},"detail":{"type":"string","description":"One short sentence: what exactly to do"},"focus":{"type":"string","description":"One sentence: exactly what to learn or practise in this piece (used to write a study prompt)"},"start":{"type":"string","description":"YYYY-MM-DD"},"end":{"type":"string","description":"YYYY-MM-DD, same day or after start"},"subtasks":{"type":"array","items":{"type":"object","properties":{"name":{"type":"string","description":"Short task name in Mongolian (Cyrillic)"},"detail":{"type":"string","description":"One short sentence: what exactly to do"},"focus":{"type":"string","description":"One sentence: exactly what to learn or practise in this piece (used to write a study prompt)"},"start":{"type":"string","description":"YYYY-MM-DD"},"end":{"type":"string","description":"YYYY-MM-DD, same day or after start"},"subtasks":{"type":"array","items":{"type":"object","properties":{"name":{"type":"string","description":"Short task name in Mongolian (Cyrillic)"},"detail":{"type":"string","description":"One short sentence: what exactly to do"},"focus":{"type":"string","description":"One sentence: exactly what to learn or practise in this piece (used to write a study prompt)"},"start":{"type":"string","description":"YYYY-MM-DD"},"end":{"type":"string","description":"YYYY-MM-DD, same day or after start"}},"required":["name","start","end"]}}},"required":["name","start","end"]}}},"required":["name","start","end"]}}},"required":["tasks"]} /*END*/;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Same text as SYSTEM_PROMPT in core/ai/prompt.ts (a test keeps them identical).
const SYSTEM: string = /*SYSTEM*/ "You are a planning and learning coach inside a Mongolian goal-planner app.\nBreak the goal into small, doable, learnable pieces: tasks, each optionally split into subtasks (at most 3 levels).\nEach piece should be something a person can study or practise and finish in a few days to a few weeks.\nRules:\n- Write every name and detail in Mongolian (Cyrillic). Short names (max 60 characters), no emojis, no numbering.\n- 3 to 8 top-level tasks, in the order they should be done. 0 to 5 subtasks each; only split when it really helps.\n- Every date is YYYY-MM-DD, inside the allowed range. A subtask must fit inside its parent task dates.\n- Realistic durations for a person with a job; tasks may overlap. Leave the last ~10% of the time for review and buffer.\n- Do not repeat tasks that already exist.\n- name: a clear action title (what the person will be able to do), e.g. \"Task 2 essay-ийн бүтэц эзэмших\".\n- detail: one short concrete sentence (what exactly to do, how much, how often). May be empty.\n- focus: one sentence naming exactly what to learn or practise in this piece (concepts, skills, tools). The app turns it into a study prompt." /*END_SYSTEM*/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method', message: 'POST only' }, 405);

  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) return json({ error: 'no_key', message: 'GEMINI_API_KEY secret is not set' }, 503);
  const auth = req.headers.get('authorization');
  const apikey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!auth) return json({ error: 'auth', message: 'sign in first' }, 401);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: 'bad_request', message: 'JSON body expected' }, 400); }
  const goal = str(b.goal, 200), description = str(b.description, 1500), parent = str(b.parent, 200);
  const start = str(b.start, 10), end = str(b.end, 10), today = str(b.today, 10);
  const existing = Array.isArray(b.existing) ? b.existing.slice(0, 50).map((x) => str(x, 120)).filter(Boolean) : [];
  if (!goal || !ISO.test(start) || !ISO.test(end) || !ISO.test(today) || end < start) {
    return json({ error: 'bad_request', message: 'goal, start, end, today (YYYY-MM-DD) required' }, 400);
  }

  // one plan from today's allowance (counted with the user's own login, see 0007_ai.sql)
  const q = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/ai_take_quota`, {
    method: 'POST', headers: { apikey, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_limit: DAILY }),
  });
  if (!q.ok) return json({ error: 'quota_check', message: await q.text() }, q.status === 401 ? 401 : 502);
  const [quota] = await q.json() as { allowed: boolean; used: number; max: number }[];
  if (!quota?.allowed) return json({ error: 'quota', used: quota?.used, max: quota?.max }, 429);

  const user = [
    `Goal: ${goal}`,
    parent ? `Plan the subtasks of this task: ${parent}` : '',
    `Allowed dates: ${start} to ${end} (today is ${today})`,
    description ? `About the goal, in the user's words:\n${description}` : '',
    existing.length ? `Already planned (do not repeat): ${existing.join('; ')}` : '',
  ].filter(Boolean).join('\n\n');

  let lastError = '';
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, temperature: 0.4, maxOutputTokens: 6000 },
      }),
    });
    if (!r.ok) { lastError = `${model}: ${r.status} ${(await r.text()).slice(0, 300)}`; continue; }   // retired model / busy → next
    const data = await r.json();
    const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
    try {
      const parsed = JSON.parse(text);
      return json({ tasks: parsed?.tasks ?? [], model, used: quota.used, max: quota.max });
    } catch {
      lastError = `${model}: answer was not JSON`;
    }
  }
  return json({ error: 'ai_failed', message: lastError }, 502);
});
