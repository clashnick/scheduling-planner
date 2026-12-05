import { applyPostpone, findPath, planPostpone, updateTask, type Container, type Goal, type ISODate, type Task } from '../planner';
import type { CoachChange } from './coach';
import { promptForTask, promptNote } from './learningPrompt';

/**
 * Applying the coach's changes after the user confirmed them. Pure: goals in, new goals out.
 * Each change is checked against the plans as they are NOW (they may have changed since the AI answered);
 * a change that no longer fits fails with a Mongolian reason and the others still go through.
 */

export type ChangeResult = { change: CoachChange; ok: boolean; text: string };

const md = (d: ISODate) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const clamp = (d: ISODate, lo: ISODate, hi: ISODate) => (d < lo ? lo : d > hi ? hi : d);

type Found = { goal: Goal; path: Task[] };
function find(goals: readonly Goal[], goalId: string, taskId: string | null): Found | null {
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) return null;
  if (!taskId) return { goal, path: [] };
  const path = findPath(goal.tasks, taskId);
  return path ? { goal, path } : null;
}

/** One line for the confirmation card, e.g. "«Hooks» — дууссан болгох". */
export function describeChange(goals: readonly Goal[], c: CoachChange): string {
  const f = find(goals, c.goalId, c.op === 'add_task' ? c.parentTaskId : c.taskId);
  const target = f ? (f.path.at(-1)?.name ?? f.goal.name) : '(олдсонгүй)';
  switch (c.op) {
    case 'complete': return `«${target}» — дууссан болгох`;
    case 'reopen': return `«${target}» — дахин нээх (дуусаагүй болгох)`;
    case 'postpone': {
      const t = f?.path.at(-1);
      return `«${target}» — ${t ? `${md(t.end)} → ` : ''}${md(c.newEnd)} хүртэл хойшлуулах (${c.reason})`;
    }
    case 'add_task': {
      const what = c.parentTaskId ? 'дэд ажил' : 'ажил';
      return `«${target}» дотор шинэ ${what} «${c.name}» нэмэх`;
    }
  }
}

/** Write a container's new task list back into the goal (the goal itself, or the parent task of a subtask). */
function putTasks(goal: Goal, parent: Task | null, tasks: Task[]): Goal {
  return parent ? { ...goal, tasks: updateTask(goal.tasks, parent.id, (p) => ({ ...p, tasks })) } : { ...goal, tasks };
}

function applyOne(goals: Goal[], c: CoachChange, today: ISODate, newId: () => string): { goals: Goal[]; error?: string } {
  const f = find(goals, c.goalId, c.op === 'add_task' ? c.parentTaskId : c.taskId);
  if (!f) return { goals, error: 'олдсонгүй (устгагдсан байж магадгүй)' };
  const { goal, path } = f;
  const replace = (g: Goal) => goals.map((x) => (x.id === g.id ? g : x));

  if (c.op === 'complete' || c.op === 'reopen') {
    const done = c.op === 'complete';
    const t = path.at(-1)!;
    if (t.done === done) return { goals, error: done ? 'аль хэдийн дууссан байна' : 'аль хэдийн нээлттэй байна' };
    return { goals: replace({ ...goal, tasks: updateTask(goal.tasks, t.id, (x) => ({ ...x, done, doneOn: done ? today : null })) }) };
  }

  if (c.op === 'postpone') {
    const parent = path.length > 1 ? path[path.length - 2]! : null;
    const box: Container = parent ? { tasks: parent.tasks, deadline: parent.end, budget: parent.budget } : goal;
    const plan = planPostpone(box, c.taskId, c.newEnd, true);
    if (!plan.ok) {
      const why = { task_done: 'дууссан ажлыг хойшлуулах боломжгүй', end_not_later: 'шинэ огноо одоогийнхоос хойно байх ёстой', invalid_date: 'огноо буруу', task_not_found: 'олдсонгүй' } as const;
      return { goals, error: why[plan.error] };
    }
    const r = applyPostpone(box, plan.value, c.reason, today);
    if (!r.ok) return { goals, error: 'хойшлуулж чадсангүй' };
    return { goals: replace(putTasks(goal, parent, r.value.tasks)) };
  }

  // add_task: under the goal, or as a subtask of path's last task; dates kept inside the parent
  if (c.op !== 'add_task') return { goals };
  const parent = path.at(-1) ?? null;
  const lo = parent ? parent.start : goal.start;
  const hi = parent ? parent.end : goal.deadline;
  const siblings = parent ? parent.tasks : goal.tasks;
  if (siblings.some((s) => s.name.toLowerCase() === c.name.toLowerCase())) return { goals, error: 'ийм нэртэй ажил аль хэдийн байна' };
  const start = clamp(c.start ?? (today > lo ? today : lo), lo, hi);
  let end = clamp(c.end ?? hi, lo, hi);
  if (end < start) end = start;
  const task: Task = {
    id: newId(), name: c.name, detail: c.detail, start, end, done: false, doneOn: null, createdOn: today,
    budget: 0, history: [], notes: [], tasks: [],
  };
  task.notes = [promptNote(promptForTask(goal.name, [...path, task]), new Date().toISOString(), newId())];
  return { goals: replace(putTasks(goal, parent, [...siblings, task])) };
}

/** Apply the confirmed changes in order. Every change reports what happened, in words for the chat. */
export function applyChanges(goals: Goal[], changes: readonly CoachChange[], today: ISODate, newId: () => string): { goals: Goal[]; results: ChangeResult[] } {
  let cur = goals;
  const results: ChangeResult[] = [];
  for (const c of changes) {
    const line = describeChange(cur, c);
    const r = applyOne(cur, c, today, newId);
    if (r.error) results.push({ change: c, ok: false, text: `${line}: ${r.error}` });
    else { cur = r.goals; results.push({ change: c, ok: true, text: line }); }
  }
  return { goals: cur, results };
}
