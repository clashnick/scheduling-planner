import { useState } from 'react';
import {
  countTasks, diffDays, durationDays, findPath, formatMoney, goalStats, removeTask, updateTask,
  type Container, type Goal, type Task,
} from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { BudgetForm, EditDatesForm, PostponeForm } from './forms';
import { BudgetBar, ProgressBar, TaskStatusChip, goalColor } from './parts';
import { TaskList } from './TaskList';
import { Timeline } from './Timeline';
import { days, fmtDate } from './text';

type Mode = 'idle' | 'postpone' | 'edit' | 'budget' | 'confirm-delete';

/** A task's own screen: works like a goal screen, one level down. Any depth. */
export function TaskPage({ goal, taskId, today, onChange }: { goal: Goal; taskId: string; today: string; onChange: (g: Goal) => void }) {
  const [mode, setMode] = useState<Mode>('idle');
  const path = findPath(goal.tasks, taskId);
  const task = path?.at(-1);
  if (!path || !task) return <div className="empty"><b>Ажил олдсонгүй</b>Устгагдсан эсвэл холбоос буруу байна.</div>;

  const parent = path.length > 1 ? path[path.length - 2]! : null;
  // what holds this task and its siblings: the goal, or the parent task
  const siblings: Container = parent ? { tasks: parent.tasks, deadline: parent.end, budget: parent.budget } : goal;
  const self: Container = { tasks: task.tasks, deadline: task.end, budget: task.budget };
  const setSiblings = (tasks: Task[]) =>
    onChange(parent ? { ...goal, tasks: updateTask(goal.tasks, parent.id, (p) => ({ ...p, tasks })) } : { ...goal, tasks });
  const replace = (t: Task) => onChange({ ...goal, tasks: updateTask(goal.tasks, task.id, () => t) });
  const close = () => setMode('idle');

  const s = goalStats(self, today);
  const sub = countTasks(task.tasks);
  const left = diffDays(task.end, today);
  const parentHref = parent ? href.taskScreen(goal.id, parent.id) : href.goal(goal.id);

  return (
    <>
      <div className="gh gh-card" style={goalColor(goal)}>
        <Timeline start={task.start} end={task.end} today={today} />
        <div className="meta">
          <TaskStatusChip task={task} today={today} />
          <span className="chip mono">{days(durationDays(task.start, task.end))}</span>
          {!task.done && left >= 0 && task.start <= today && <span className="muted">{left === 0 ? 'өнөөдөр дуусна' : `${days(left)} үлдсэн`}</span>}
        </div>
        {task.detail && <p className="detail">{task.detail}</p>}
        {sub.total > 0 && (<><ProgressBar percent={s.percent} /><span className="subtle">{s.done} / {s.total} дэд ажил дууссан</span></>)}
        {task.budget > 0 || sub.total ? <BudgetBar goal={self} label="Төсөв (дэд ажлууд / энэ ажил)" /> : <span className="subtle">Төсөв: тавиагүй</span>}
        {s.plannedOverrun > 0 && <div className="banner">Дэд ажлууд энэ ажлын дуусах өдрөөс <b>{days(s.plannedOverrun)}</b> хэтэрч байна.</div>}
        {task.history.length > 0 && (
          <div className="hist"><h4>Хойшлуулсан түүх</h4><ul>
            {task.history.map((h, i) => h.type === 'shift'
              ? <li key={i} className="sys"><span className="mono">{fmtDate(h.fromStart, today)} → {fmtDate(h.toStart, today)}</span> · +{days(h.days)} шилжсэн</li>
              : <li key={i}><span className="mono">{fmtDate(h.fromEnd, today)} → {fmtDate(h.toEnd, today)}</span> · +{days(h.days)} · {h.reason}</li>)}
          </ul></div>
        )}
        {mode === 'idle' && (
          <div className="row">
            {!task.done && <button className="btn small" onClick={() => setMode('postpone')}>Хойшлуулах</button>}
            <button className="btn small" onClick={() => setMode('edit')}>Хугацаа засах</button>
            <button className="btn small" onClick={() => replace({ ...task, done: !task.done, doneOn: task.done ? null : today })}>{task.done ? 'Дуусаагүй болгох' : 'Дууссан'}</button>
            <button className="btn small text" onClick={() => setMode('budget')}>Төсөв {task.budget ? `(${formatMoney(task.budget)} ₮)` : ''}</button>
            <button className="btn small text" onClick={() => setMode('confirm-delete')}>Устгах</button>
          </div>
        )}
        {mode === 'postpone' && <PostponeForm goal={siblings} task={task} today={today} onDone={(ts) => { close(); setSiblings(ts); }} onCancel={close} />}
        {mode === 'edit' && <EditDatesForm start={task.start} end={task.end} today={today} endKey="end" onSave={(st, en) => { close(); replace({ ...task, start: st, end: en }); }} onCancel={close} />}
        {mode === 'budget' && <BudgetForm label="Ажлын төсөв" value={task.budget} onSave={(n) => { close(); replace({ ...task, budget: n }); }} onCancel={close} />}
        {mode === 'confirm-delete' && (
          <div className="confirm"><span>{sub.total ? `${sub.total} дэд ажилтай нь устгах уу?` : 'Энэ ажлыг устгах уу?'}</span>
            <button className="btn danger small" onClick={() => { onChange({ ...goal, tasks: removeTask(goal.tasks, task.id) }); window.location.replace(parentHref); }}>Тийм, устга</button>
            <button className="btn small" onClick={close}>Болих</button></div>
        )}
      </div>

      <TaskList goalId={goal.id} container={self} parentStart={task.start} color={`var(--g${goal.color % 6})`} today={today}
        focusTaskId={null} title="Дэд ажлууд" emptyText="Энэ ажлыг жижиг алхмуудад хуваахын тулд дэд ажил нэмнэ үү."
        onTasksChange={(tasks) => replace({ ...task, tasks })} />
    </>
  );
}
