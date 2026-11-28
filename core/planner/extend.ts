import { diffDays, isISODate } from './dates';
import type { Goal, ISODate, Result } from './types';

export type ExtendError = 'invalid_date' | 'deadline_not_later' | 'reason_required';

/** Move a goal's deadline later, with a required reason kept in history. */
export function extendDeadline(
  goal: Goal,
  newDeadline: ISODate,
  reason: string,
  today: ISODate,
): Result<Goal, ExtendError> {
  if (!isISODate(newDeadline)) return { ok: false, error: 'invalid_date' };
  if (newDeadline <= goal.deadline) return { ok: false, error: 'deadline_not_later' };
  const why = reason.trim();
  if (!why) return { ok: false, error: 'reason_required' };
  return {
    ok: true,
    value: {
      ...goal,
      deadline: newDeadline,
      extensions: [
        ...goal.extensions,
        { on: today, fromDeadline: goal.deadline, toDeadline: newDeadline, days: diffDays(newDeadline, goal.deadline), reason: why },
      ],
    },
  };
}

export type EditDatesError = 'invalid_date' | 'end_before_start';

/**
 * Correct a goal's or task's dates in any direction (earlier, later, shorter).
 * Unlike extendDeadline this needs no reason and writes no history: it is for
 * fixing a wrong entry, not for being late.
 */
export function editDates<T extends { start: ISODate }>(
  item: T,
  start: ISODate,
  end: ISODate,
  endKey: 'end' | 'deadline',
): Result<T, EditDatesError> {
  if (!isISODate(start) || !isISODate(end)) return { ok: false, error: 'invalid_date' };
  if (end < start) return { ok: false, error: 'end_before_start' };
  return { ok: true, value: { ...item, start, [endKey]: end } };
}
