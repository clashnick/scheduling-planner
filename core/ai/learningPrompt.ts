import { durationDays, type Note, type Task } from '../planner';

/** What the study prompt is built from. */
export type LearningInput = {
  goal: string;
  /** Names from the top task down to this one, e.g. ['Writing сайжруулах', 'Task 2 essay бүтэц']. */
  path: string[];
  /** What exactly to learn or practise (from the AI's "focus", or the task's detail). */
  focus: string;
  start: string;
  end: string;
  /** The user's own words about their level and time (optional). */
  context?: string;
};

/**
 * A prompt the user pastes into ChatGPT / Claude / Gemini. It always asks for the same four parts:
 * theory step by step → practice with real materials → a schedule for the available days → short key points.
 * One template for every task keeps the answers consistent; improve it here and every new prompt improves.
 */
export function buildLearningPrompt(p: LearningInput): string {
  const task = p.path[p.path.length - 1] ?? p.goal;
  const n = Math.max(1, durationDays(p.start, p.end));
  const lines = [
    `Чи туршлагатай багш, дасгалжуулагч. Надад «${task}» сэдвийг сурч, бодитоор хэрэгжүүлэхэд туслаарай.`,
    '',
    'Нөхцөл:',
    `- Том зорилго: ${p.goal}`,
    p.path.length > 1 ? `- Энэ хэсэг: ${p.path.join(' › ')}` : null,
    p.focus.trim() ? `- Яг юу сурах вэ: ${p.focus.trim()}` : null,
    `- Хугацаа: ${p.start} – ${p.end} (${n} хоног)`,
    p.context?.trim() ? `- Миний тухай: ${p.context.trim()}` : null,
    '',
    'Монгол хэлээр, яг дараах бүтэцтэй хариул:',
    '1. Онол — алхам алхмаар. Энгийнээс эхэлж нарийн руу, алхам бүрт богино тайлбар, жишээ.',
    '2. Практик — хийх дасгал, жижиг даалгавар. YouTube видео, вэб сайт, ном, апп зэрэг материал санал болго: нэр, суваг эсвэл зохиогч, хайх түлхүүр үгтэй нь. Холбоос таамаглаж зохиож болохгүй — итгэлгүй бол YouTube-д хайх үгийг өг.',
    `3. Хуваарь — эдгээрийг ${n} хоногт өдөр өдрөөр нь хэрхэн хуваах.`,
    '4. Гол санаанууд — цээжлэхэд хялбар 5–7 богино мөр.',
  ];
  // optional lines are null: drop them; '' lines are the intended paragraph breaks
  return lines.filter((l): l is string => l !== null).join('\n');
}

export const promptNote = (text: string, at: string, id: string): Note => ({ id, text, at, kind: 'prompt' });
export const hasPrompt = (notes: Note[]) => notes.some((n) => n.kind === 'prompt');

/** Study prompt for a task the user made themselves (no AI call): the focus is the task's detail. */
export function promptForTask(goal: string, path: Task[], context = ''): string {
  const t = path[path.length - 1]!;
  return buildLearningPrompt({ goal, path: path.map((x) => x.name), focus: t.detail, start: t.start, end: t.end, context });
}
