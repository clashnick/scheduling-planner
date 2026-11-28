import { useState } from 'react';
import { countTasks, diffDays, durationDays, formatMoney, taskState, type Container, type Task } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { BudgetForm, EditDatesForm, PostponeForm } from './forms';
import { TaskStatusChip } from './parts';
import { days, fmtDate } from './text';

type Mode = 'idle' | 'postpone' | 'edit' | 'budget' | 'confirm-delete';

/**
 * One task in a list. `container` is what holds it and its siblings (the goal, or a parent task);
 * every change comes back as that container's new task list.
 */
export function TaskCard({ goalId, container, task, today, flash, color, parentOverdue, onTasksChange }: {
  goalId: string; container: Container; task: Task; today: string; flash: boolean; color: string;
  parentOverdue: boolean; onTasksChange: (tasks: Task[]) => void;
}) {
  const [mode, setMode] = useState<Mode>('idle');
  const st = taskState(task, today);
  const left = diffDays(task.end, today);
  const postponed = task.history.some((h) => h.type === 'postpone');
  const shifted = task.history.some((h) => h.type === 'shift');
  const sub = countTasks(task.tasks);
  const nameOf = (id: string) => container.tasks.find((t) => t.id === id)?.name ?? '—';
  const replace = (t: Task) => onTasksChange(container.tasks.map((x) => (x.id === t.id ? t : x)));
  const close = () => setMode('idle');

  const cls = ['task', task.done && 'done', st === 'soon' && 'st-soon', st === 'late' && 'st-late', flash && 'flash'].filter(Boolean).join(' ');
  return (
    <li className={cls} id={`task-${task.id}`} style={{ '--c': color } as React.CSSProperties}>
      <a className="task-open" href={href.taskScreen(goalId, task.id)}>
        <div className="top-line">
          <h3>{task.name}</h3>
          <div className="chips">
            <TaskStatusChip task={task} today={today} />
            {!task.done && parentOverdue && <span className="chip over">Хугацаа хэтэрсэн</span>}
            {postponed && <span className="chip warn">Хойшилсон</span>}
            {!postponed && shifted && <span className="chip">Шилжсэн</span>}
          </div>
        </div>
        <div className="dates">
          <span>{fmtDate(task.start, today)} → {fmtDate(task.end, today)}</span>
          <span className="len">{days(durationDays(task.start, task.end))}
            {!task.done && st !== 'late' && st !== 'wait' && ` · ${left === 0 ? 'өнөөдөр дуусна' : `${days(left)} үлдсэн`}`}</span>
        </div>
        <div className="subrow">
          {sub.total ? <span>Дэд ажил: <b>{sub.done} / {sub.total}</b></span> : <span className="muted">Дэд ажил нэмэх</span>}
          <span aria-hidden="true">›</span>
        </div>
      </a>
      <div className="stamps">
        <span>Төсөв: <b>{task.budget ? `${formatMoney(task.budget)} ₮` : 'тавиагүй'}</b></span>
        {task.done && task.doneOn && (
          <span>Хийгдсэн: <b>{fmtDate(task.doneOn, today)}</b>{task.doneOn > task.end && ` (+${days(diffDays(task.doneOn, task.end))} хоцорсон)`}</span>
        )}
      </div>
      {task.history.length > 0 && (
        <div className="hist"><h4>Хойшлуулсан түүх</h4><ul>
          {task.history.map((h, i) => h.type === 'shift' ? (
            <li key={i} className="sys"><span className="mono">{fmtDate(h.fromStart, today)}–{fmtDate(h.fromEnd, today)} → {fmtDate(h.toStart, today)}–{fmtDate(h.toEnd, today)}</span> · «{nameOf(h.causeTaskId)}» хойшилсон тул +{days(h.days)} шилжсэн</li>
          ) : (
            <li key={i}><span className="mono">{fmtDate(h.fromEnd, today)} → {fmtDate(h.toEnd, today)}</span> · +{days(h.days)} · {h.reason} <span className="when">({fmtDate(h.on, today)})</span></li>
          ))}
        </ul></div>
      )}
      {mode === 'postpone' && <PostponeForm goal={container} task={task} today={today} onDone={(ts) => { close(); onTasksChange(ts); }} onCancel={close} />}
      {mode === 'edit' && <EditDatesForm start={task.start} end={task.end} today={today} endKey="end" onSave={(s, e) => { close(); replace({ ...task, start: s, end: e }); }} onCancel={close} />}
      {mode === 'budget' && <BudgetForm label="Ажлын төсөв" value={task.budget} onSave={(n) => { close(); replace({ ...task, budget: n }); }} onCancel={close} />}
      {mode === 'confirm-delete' && (
        <div className="confirm"><span>{sub.total ? `Энэ ажлыг ${sub.total} дэд ажилтай нь устгах уу?` : 'Энэ ажлыг устгах уу?'}</span>
          <button className="btn danger small" onClick={() => onTasksChange(container.tasks.filter((t) => t.id !== task.id))}>Тийм, устга</button>
          <button className="btn small" onClick={close}>Болих</button></div>
      )}
      {mode === 'idle' && (
        <div className="row">
          {!task.done && <button className="btn small" onClick={() => setMode('postpone')}>Хойшлуулах</button>}
          <button className="btn small" onClick={() => replace({ ...task, done: !task.done, doneOn: task.done ? null : today })}>
            {task.done ? 'Дуусаагүй болгох' : 'Дууссан'}</button>
          <button className="btn small text" onClick={() => setMode('edit')}>Хугацаа засах</button>
          <button className="btn small text" onClick={() => setMode('budget')}>Төсөв</button>
          <button className="btn small text" onClick={() => setMode('confirm-delete')}>Устгах</button>
        </div>
      )}
    </li>
  );
}
