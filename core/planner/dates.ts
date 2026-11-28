import type { ISODate } from './types';

const DAY_MS = 86_400_000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse as UTC midnight so daylight-saving changes can never shift a date. */
function toUTC(d: ISODate): number {
  const m = ISO_RE.exec(d);
  if (!m) throw new RangeError(`Not an ISO date: ${d}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function isISODate(d: string): d is ISODate {
  const m = ISO_RE.exec(d);
  if (!m) return false;
  const t = new Date(toUTC(d));
  return (
    t.getUTCFullYear() === Number(m[1]) &&
    t.getUTCMonth() + 1 === Number(m[2]) &&
    t.getUTCDate() === Number(m[3])
  );
}

export function addDays(d: ISODate, n: number): ISODate {
  return new Date(toUTC(d) + n * DAY_MS).toISOString().slice(0, 10);
}

/** a - b in whole days. */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(a) - toUTC(b)) / DAY_MS);
}

/** Inclusive length: a task from Mar 1 to Mar 3 lasts 3 days. */
export function durationDays(start: ISODate, end: ISODate): number {
  return diffDays(end, start) + 1;
}

/**
 * Where `day` sits between `start` and `end`, as 0..1 (clamped).
 * Used for the green→orange gradient: 0 = start colour, 1 = end colour.
 * A one-day range returns 0 for its only day.
 */
export function rangeFraction(start: ISODate, end: ISODate, day: ISODate): number {
  const total = diffDays(end, start);
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, diffDays(day, start) / total));
}
