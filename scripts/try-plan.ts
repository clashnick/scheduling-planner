/**
 * Try the AI planner from the terminal: the same instructions, JSON shape and checks as the app.
 *
 *   PowerShell:  $env:GEMINI_API_KEY="AIza..."        (only for this terminal window; never saved to a file)
 *                npm run plan:try -- "IELTS 7.0 авах" 2027-05-01 "Одоо 5.5. Өдөрт 1 цаг. Writing сул."
 *
 * Arguments: goal, deadline (YYYY-MM-DD), optional description, optional start (default today).
 * Optional env: GEMINI_MODELS="gemini-3.8-flash,gemini-3.5-flash-lite"
 */
import { normalizePlan, planSchema, SYSTEM_PROMPT, buildUserPrompt } from '../core/ai';
import { durationDays, type Task } from '../core/planner';

const [goal, deadline, description = '', startArg] = process.argv.slice(2);
const key = process.env.GEMINI_API_KEY;
const today = new Date().toLocaleDateString('sv-SE');           // YYYY-MM-DD in local time
const start = startArg ?? today;
const models = (process.env.GEMINI_MODELS ?? 'gemini-3.8-flash,gemini-3.5-flash-lite').split(',').map((s) => s.trim()).filter(Boolean);

if (!key) { console.error('GEMINI_API_KEY алга. PowerShell:  $env:GEMINI_API_KEY="AIza..."'); process.exit(1); }
if (!goal || !deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline < start) {
  console.error('Хэрэглээ: npm run plan:try -- "Зорилго" YYYY-MM-DD "тайлбар (заавал биш)"');
  process.exit(1);
}

type Raw = { name?: string; start?: string; end?: string; subtasks?: Raw[] };
const count = (l: Raw[] = []): [number, number] =>
  l.reduce<[number, number]>(([a, b], t) => { const [x, y] = count(t.subtasks); return [a + 1, b + x + y]; }, [0, 0]);
const allTasks = (l: Task[]): Task[] => l.flatMap((t) => [t, ...allTasks(t.tasks)]);

function printTree(tasks: Task[], prefix = '') {
  tasks.forEach((t, i) => {
    const last = i === tasks.length - 1;
    console.log(`${prefix}${last ? '└─ ' : '├─ '}${t.name}  \x1b[2m${t.start} → ${t.end} (${durationDays(t.start, t.end)} хоног)\x1b[0m`);
    const pad = prefix + (last ? '   ' : '│  ');
    if (t.detail) console.log(`${pad}\x1b[36m${t.detail}\x1b[0m`);
    printTree(t.tasks, pad);
  });
}

const user = buildUserPrompt({ goal, description, start, end: deadline, today });
for (const model of models) {
  const t0 = Date.now();
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: planSchema(), temperature: 0.4, maxOutputTokens: 6000 },
    }),
  }).catch((e: unknown) => { console.error(`✗ ${model}: холбогдож чадсангүй (${e instanceof Error ? e.message : e}). Интернэтээ шалгана уу.`); return null; });
  if (!r) continue;
  if (!r.ok) { console.error(`✗ ${model}: ${r.status} ${(await r.text()).slice(0, 300)}`); continue; }
  const data = await r.json();
  const text: string = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  let raw: { tasks?: Raw[] };
  try { raw = JSON.parse(text); } catch { console.error(`✗ ${model}: JSON биш хариу:\n${text.slice(0, 500)}`); continue; }

  const plan = normalizePlan(raw, { start, end: deadline }, { newId: () => crypto.randomUUID(), today });
  const [rawTop, rawSub] = count(raw.tasks);
  const kept = allTasks(plan);
  console.log(`\n\x1b[1m${goal}\x1b[0m  ${start} → ${deadline} (${durationDays(start, deadline)} хоног)`);
  console.log(`\x1b[2mmodel ${model} · ${((Date.now() - t0) / 1000).toFixed(1)} сек · tokens ${data?.usageMetadata?.totalTokenCount ?? '?'}\x1b[0m\n`);
  printTree(plan);
  console.log(`\nAI: ${rawTop} ажил + ${rawSub} дэд ажил → шалгалтын дараа: ${plan.length} ажил + ${kept.length - plan.length} дэд ажил`);
  const outside = allTasks(plan).filter((t) => t.start < start || t.end > deadline);
  console.log(outside.length ? `⚠ ${outside.length} ажил хугацаанаас гарсан` : '✓ Бүх огноо зорилгын хугацаанд багтсан');
  process.exit(0);
}
console.error('Аль ч загвар ажилласангүй (дээрх алдааг харна уу).');
process.exit(1);
