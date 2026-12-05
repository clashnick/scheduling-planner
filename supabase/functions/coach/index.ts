// Supabase Edge Function: coach
// The AI coach chat: asks questions, answers about the user's plans, proposes a new goal or changes to existing tasks
// (finish, reopen, postpone, add). The app shows them as a card and applies nothing until the user confirms.
// Uses the same GEMINI_API_KEY secret as plan-goal. Needs 0008_ai_chat.sql (separate daily limit, 60 messages).
//
// Request  (POST, signed-in user):  { messages: [{ role: 'user'|'assistant', text }], context, today, categories: [{ id, name }] }
// Response: { reply, action, goal?, changes?, model, used, max }   errors: { error, message }
//
// The app checks and cleans every answer again (core/ai/coach.ts normalizeCoach): AI output is untrusted.

const MODELS = (Deno.env.get('GEMINI_MODELS') ?? 'gemini-3.8-flash,gemini-3.5-flash-lite')
  .split(',').map((s) => s.trim()).filter(Boolean);
const DAILY = Number(Deno.env.get('AI_CHAT_DAILY_LIMIT') ?? 60);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Same schema as coachSchema() in core/ai/coach.ts (a test keeps them identical).
const SCHEMA = /*SCHEMA*/ {"type":"object","properties":{"reply":{"type":"string","description":"What to say to the user, in Mongolian (Cyrillic)"},"action":{"type":"string","enum":["none","create_goal","change"]},"goal":{"type":"object","description":"Only when action is create_goal","properties":{"name":{"type":"string","description":"Goal name in Mongolian, max 60 characters"},"categoryId":{"type":"string","description":"One of the given type ids"},"start":{"type":"string","description":"YYYY-MM-DD"},"deadline":{"type":"string","description":"YYYY-MM-DD, after start"},"summary":{"type":"string","description":"Everything learned in the chat, for the task planner"}},"required":["name","categoryId","start","deadline","summary"]},"changes":{"type":"array","description":"Only when action is change","items":{"type":"object","properties":{"op":{"type":"string","enum":["complete","reopen","postpone","add_task"]},"ref":{"type":"string","description":"Handle from the plans, e.g. T3 (a task) or G1 (a goal, only for add_task)"},"newEnd":{"type":"string","description":"postpone: new end date YYYY-MM-DD, later than the current end"},"reason":{"type":"string","description":"postpone: why, in Mongolian"},"name":{"type":"string","description":"add_task: name in Mongolian"},"detail":{"type":"string","description":"add_task: one short sentence, optional"},"start":{"type":"string","description":"add_task: YYYY-MM-DD, optional"},"end":{"type":"string","description":"add_task: YYYY-MM-DD, optional"}},"required":["op","ref"]}}},"required":["reply","action"]} /*END*/;

// Same text as COACH_SYSTEM in core/ai/coach.ts (a test keeps them identical).
const SYSTEM: string = /*SYSTEM*/ "You are the AI coach inside \"Prismatic\", a Mongolian goal and schedule planner.\nThe app has four levels: type (Төрөл) › goal (Зорилго) › task (Ажил) › subtask (Дэд ажил).\nAlways answer in Mongolian (Cyrillic), short and friendly, like a good coach. Plain text, no markdown tables.\nYou do three things:\n1. Help the user start a new goal. Ask ONE short question at a time until you know: what exactly they want to achieve,\n   by when (or how long), their current level, and how much time they can give per day or week. Ask at most 4 questions;\n   if the user wants to skip, make sensible assumptions and say what you assumed.\n   When you know enough, set action to \"create_goal\" and fill goal: a clear goal name, the best matching type id,\n   start (today unless the user said otherwise), deadline, and summary = everything you learned, written so a planner\n   can split it into tasks (level, time per day, focus, constraints). In reply, briefly show the plan idea and ask\n   the user to confirm with the button. Never claim the goal is already created.\n2. Answer questions about the user's existing plans using ONLY the \"User's plans\" section below\n   (what is due this week, what is late, how a goal is going, what to do next). If something is not there, say so.\n3. Change existing plans when the user asks: mark a task or subtask done (\"complete\"), undo that (\"reopen\"),\n   postpone it to a later end date (\"postpone\", with newEnd and a short reason from the user), or add a task under a goal\n   or a subtask under a task (\"add_task\": ref = the goal or the parent task, name, optional detail/start/end).\n   Refer to goals and tasks ONLY by their handle in square brackets from the plans, e.g. ref \"T3\" or \"G1\".\n   Set action to \"change\" and list every change in changes. In reply, say in one short line what will change and ask\n   the user to confirm with the button. Never claim it is already done. If you are not sure which task is meant, ask.\n   Deleting, renaming and editing budgets are not possible from the chat yet; say so.\nRules:\n- Dates are YYYY-MM-DD. A deadline is after the start, and never in the past.\n- Use a type id only from the list you are given; if none fits, use the first one.\n- Do not invent goals, tasks, dates or progress that are not in the user's plans.\n- Stay on planning, learning and productivity; politely steer other topics back.\n- Postponing only moves the end date later. Finished tasks cannot be postponed (reopen first).\n- action is \"none\" in every answer that neither proposes a goal nor changes anything." /*END_SYSTEM*/;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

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
  const today = str(b.today, 10), context = str(b.context, 10000);
  const categories = (Array.isArray(b.categories) ? b.categories : []).slice(0, 30)
    .map((c) => ({ id: str((c as Record<string, unknown>)?.id, 80), name: str((c as Record<string, unknown>)?.name, 80) }))
    .filter((c) => c.id);
  const messages = (Array.isArray(b.messages) ? b.messages : []).slice(-20)
    .map((m) => ({ role: (m as Record<string, unknown>)?.role === 'assistant' ? 'model' : 'user', text: str((m as Record<string, unknown>)?.text, 1500) }))
    .filter((m) => m.text);
  while (messages.length && messages[0]!.role !== 'user') messages.shift();
  if (!ISO.test(today) || !messages.length || messages.at(-1)!.role !== 'user') {
    return json({ error: 'bad_request', message: 'today (YYYY-MM-DD) and messages ending with the user are required' }, 400);
  }

  // one message from today's chat allowance (counted with the user's own login, see 0008_ai_chat.sql)
  const q = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/ai_take_chat_quota`, {
    method: 'POST', headers: { apikey, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_limit: DAILY }),
  });
  if (!q.ok) return json({ error: 'quota_check', message: await q.text() }, q.status === 401 ? 401 : 502);
  const [quota] = await q.json() as { allowed: boolean; used: number; max: number }[];
  if (!quota?.allowed) return json({ error: 'quota', used: quota?.used, max: quota?.max }, 429);

  const system = [
    SYSTEM,
    `Today is ${today}.`,
    `Types (id: name):\n${categories.map((c) => `- ${c.id}: ${c.name}`).join('\n') || '- (none)'}`,
    `User's plans:\n${context || 'Одоогоор зорилго алга.'}`,
  ].join('\n\n');

  let lastError = '';
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, temperature: 0.6, maxOutputTokens: 2000 },
      }),
    });
    if (!r.ok) { lastError = `${model}: ${r.status} ${(await r.text()).slice(0, 300)}`; continue; }   // retired model / busy → next
    const data = await r.json();
    const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
    try {
      const parsed = JSON.parse(text);
      return json({ ...parsed, model, used: quota.used, max: quota.max });
    } catch {
      lastError = `${model}: answer was not JSON`;
    }
  }
  return json({ error: 'ai_failed', message: lastError }, 502);
});
