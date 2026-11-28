import { addDays, diffDays, isISODate } from './dates';
import { shiftTree } from './tree';
import type { Container, ISODate, Result, Task } from './types';

export type Shift = {
  taskId: string;
  from: { start: ISODate; end: ISODate };
  to: { start: ISODate; end: ISODate };
};

export type PostponePlan = {
  taskId: string;
  fromEnd: ISODate;
  newEnd: ISODate;
  delta: number;
  shifts: Shift[];
  /** Latest end date across the goal after the plan is applied. */
  lastEnd: ISODate;
  /** Days the plan runs past the goal deadline (0 = fits). */
  overrunDays: number;
};

export type PostponeError =
  | 'task_not_found'
  | 'task_done'
  | 'invalid_date'
  | 'end_not_later'
  | 'reason_required';

/**
 * Work out what postponing a task would do, without changing anything.
 * Cascade: every other unfinished task that starts after the postponed task's
 * current end moves by the same number of days.
 */
export function planPostpone(
  goal: Pick<Container, 'tasks' | 'deadline'>,
  taskId: string,
  newEnd: ISODate,
  cascade: boolean,
): Result<PostponePlan, Exclude<PostponeError, 'reason_required'>> {
  const task = goal.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, error: 'task_not_found' };
  if (task.done) return { ok: false, error: 'task_done' };
  if (!isISODate(newEnd)) return { ok: false, error: 'invalid_date' };
  if (newEnd <= task.end) return { ok: false, error: 'end_not_later' };

  const delta = diffDays(newEnd, task.end);
  const shifts: Shift[] = cascade
    ? goal.tasks
        .filter((o) => o.id !== task.id && !o.done && o.start > task.end)
        .map((o) => ({
          taskId: o.id,
          from: { start: o.start, end: o.end },
          to: { start: addDays(o.start, delta), end: addDays(o.end, delta) },
        }))
    : [];

  const shiftedEnd = new Map(shifts.map((s) => [s.taskId, s.to.end]));
  let lastEnd = newEnd;
  for (const o of goal.tasks) {
    if (o.id === task.id) continue;
    const e = shiftedEnd.get(o.id) ?? o.end;
    if (e > lastEnd) lastEnd = e;
  }

  return {
    ok: true,
    value: {
      taskId,
      fromEnd: task.end,
      newEnd,
      delta,
      shifts,
      lastEnd,
      overrunDays: lastEnd > goal.deadline ? diffDays(lastEnd, goal.deadline) : 0,
    },
  };
}

/**
 * Apply a plan and record history. Returns a new container (goal or parent task);
 * the input is never mutated. Shifted tasks take their unfinished subtasks with them.
 */
export function applyPostpone<C extends Pick<Container, 'tasks'>>(
  goal: C,
  plan: PostponePlan,
  reason: string,
  today: ISODate,
): Result<C, 'reason_required' | 'task_not_found'> {
  const why = reason.trim();
  if (!why) return { ok: false, error: 'reason_required' };
  if (!goal.tasks.some((t) => t.id === plan.taskId)) return { ok: false, error: 'task_not_found' };

  const shiftById = new Map(plan.shifts.map((s) => [s.taskId, s]));
  const tasks: Task[] = goal.tasks.map((t) => {
    if (t.id === plan.taskId) {
      return {
        ...t,
        end: plan.newEnd,
        history: [
          ...t.history,
          { type: 'postpone', on: today, fromEnd: plan.fromEnd, toEnd: plan.newEnd, days: plan.delta, reason: why },
        ],
      };
    }
    const s = shiftById.get(t.id);
    if (!s) return t;
    return {
      ...t,
      start: s.to.start,
      end: s.to.end,
      tasks: shiftTree(t.tasks, plan.delta),
      history: [
        ...t.history,
        {
          type: 'shift',
          on: today,
          causeTaskId: plan.taskId,
          days: plan.delta,
          fromStart: s.from.start,
          fromEnd: s.from.end,
          toStart: s.to.start,
          toEnd: s.to.end,
        },
      ],
    };
  });
  return { ok: true, value: { ...goal, tasks } };
}
