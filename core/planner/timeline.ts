import { diffDays, durationDays } from './dates';
import type { ISODate } from './types';

export type TimelinePhase = 'before' | 'running' | 'soon' | 'late' | 'done';

/**
 * Everything the day-progress bar needs. Fractions are positions on the drawn track (0..1).
 * When late, the track grows past the end so the overdue days fit: `endAt` is where the
 * planned end sits on that longer track.
 */
export type TimelineView = {
  phase: TimelinePhase;
  /** Planned length in days, counting both ends (Mar 1–Mar 3 = 3). */
  total: number;
  /** Whole days already gone since the start (0 on the first day). */
  elapsed: number;
  /** Days left after today (0 on the last day). Negative never: see `overdue`. */
  left: number;
  /** Days past the end (0 unless late). */
  overdue: number;
  /** Days until the start (0 unless before). */
  startsIn: number;
  /** Where today's dot sits. */
  dotAt: number;
  /** Where the planned end sits (1 unless late). */
  endAt: number;
  /** Where the yellow "less than 1/3 left" zone begins. */
  soonFrom: number;
};

/**
 * The yellow zone uses the same rule as taskState: yellow when the days left
 * after today are fewer than a third of the task's length.
 */
export function timelineView(start: ISODate, end: ISODate, today: ISODate, done = false): TimelineView {
  const total = Math.max(1, durationDays(start, end));
  const firstSoonDay = Math.max(0, Math.floor(total - 1 - total / 3) + 1);
  const base = { total, soonFrom: firstSoonDay / total, endAt: 1, overdue: 0, startsIn: 0 };

  if (today < start) {
    return { ...base, phase: done ? 'done' : 'before', elapsed: 0, left: total - 1, startsIn: diffDays(start, today), dotAt: 0 };
  }
  if (today > end) {
    if (done) return { ...base, phase: 'done', elapsed: total, left: 0, dotAt: 1 };
    const overdue = diffDays(today, end);
    const endAt = total / (total + overdue);
    return { ...base, phase: 'late', elapsed: total, left: 0, overdue, endAt, soonFrom: base.soonFrom * endAt, dotAt: 1 };
  }
  const elapsed = diffDays(today, start);
  const phase: TimelinePhase = done ? 'done' : elapsed >= firstSoonDay ? 'soon' : 'running';
  return { ...base, phase, elapsed, left: diffDays(end, today), dotAt: elapsed / total };
}
