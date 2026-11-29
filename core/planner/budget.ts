import type { Container } from './types';

export type BudgetRollup = {
  /** Sum of all task budgets. */
  planned: number;
  /** Goal budget (0 = not set). */
  cap: number;
  over: boolean;
  overBy: number;
  /** planned / cap as 0..100, capped at 100. 0 when no cap is set. */
  percent: number;
};

export function budgetRollup(goal: Pick<Container, 'tasks' | 'budget'>): BudgetRollup {
  const planned = goal.tasks.reduce((sum, t) => sum + t.budget, 0);
  const cap = goal.budget;
  const over = cap > 0 && planned > cap;
  return {
    planned,
    cap,
    over,
    overBy: over ? planned - cap : 0,
    percent: cap > 0 ? Math.min(100, Math.round((planned / cap) * 100)) : 0,
  };
}

/**
 * Parse budget input: "300000", "300k", "1.5m", "300 000 ₮", Cyrillic к/м too.
 * Empty input = 0. Returns null when the text is not a valid amount.
 */
export function parseMoney(input: string): number | null {
  const s = input.toLowerCase().replace(/[\s,₮]/g, '');
  if (!s) return 0;
  const m = /^(\d+(?:\.\d+)?)([kmкм])?$/.exec(s);
  if (!m) return null;
  const unit = m[2];
  const mult = !unit ? 1 : unit === 'k' || unit === 'к' ? 1_000 : 1_000_000;
  return Math.round(parseFloat(m[1]!) * mult);
}

/**
 * Why a budget input is not accepted, in plain Mongolian; null when it is fine.
 * `example` is shown in the generic message ("300k эсвэл 300000").
 */
export function budgetInputError(input: string, example = '300k эсвэл 300000'): string | null {
  if (parseMoney(input) !== null) return null;
  const s = input.replace(/[\s,₮]/g, '');
  if (/^[-−–]/.test(s) && parseMoney(s.slice(1)) !== null) return 'Төсөв сөрөг байж болохгүй.';
  return `Төсвийг тоогоор бичнэ үү. Жишээ: ${example}.`;
}

/** 950 → "950", 12500 → "12.5k", 1500000 → "1.5M". */
export function formatMoney(n: number): string {
  const v = Math.round(n);
  if (v >= 1_000_000) return `${Math.round(v / 10_000) / 100}M`;
  if (v >= 1_000) return `${Math.round(v / 100) / 10}k`;
  return String(v);
}
