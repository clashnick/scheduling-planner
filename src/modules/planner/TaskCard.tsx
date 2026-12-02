import { useState } from 'react';
import { budgetRollup, countTasks, diffDays, durationDays, formatMoney, taskState, type Container, type Task } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { BudgetForm, EditDatesForm, PostponeForm } from './forms';
import { NotesButton, NotesPanel } from './Notes';
import { TaskStatusChip, Tile } from './parts';
import { Timeline } from './Timeline';
import { days, fmtDate } from './text';

type Mode = 'idle' | 'more' | 'postpone' | 'edit' | 'budget' | 'confirm-delete' | 'notes';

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
  const money = budgetRollup({ tasks: task.tasks, budget: task.budget });
  const nameOf = (id: string) => container.tasks.find((t) => t.id === id)?.name ?? '—';
  const replace = (t: Task) => onTasksChange(container.tasks.map((x) => (x.id === t.id ? t : x)));
  const close = () => setMode('idle');
  const open = href.taskScreen(goalId, task.id);

  const timeNote = task.done
    ? (task.doneOn ? `${fmtDate(task.doneOn, today)}-нд дууссан` : 'дууссан')
    : st === 'late' ? `${days(-left)} хоцорсон`
    : st === 'wait' ? `${fmtDate(task.start, today)}-нд эхэлнэ`
    : left === 0 ? 'өнөөдөр дуусна' : `${days(left)} үлдсэн`;

  const cls = ['task', task.done && 'done', st === 'soon' && 'st-soon', st === 'late' && 'st-late', flash && 'flash',
    task.notes.length > 0 && 'has-notes'].filter(Boolean).join(' ');
  return (
    <li className={cls} id={`task-${task.id}`} style={{ '--c': color } as React.CSSProperties}>
      <div className="task-head">
        <button className={task.done ? 'ck on' : 'ck'} aria-label={task.done ? 'Дуусаагүй болгох' : 'Дууссан гэж тэмдэглэх'}
          onClick={() => replace({ ...task, done: !task.done, doneOn: task.done ? null : today })}>{task.done ? '✓' : ''}</button>
        <a className="task-name" href={open}>{task.name}</a>
        <TaskStatusChip task={task} today={today} />
      </div>

      <a className="task-body" href={open}>
        <Timeline start={task.start} end={task.end} today={today} done={task.done} compact />
        <div className="tiles">
          <Tile label="Хугацаа" value={days(durationDays(task.start, task.end))} note={timeNote} tone={st === 'late' ? 'bad' : st === 'soon' ? 'warn' : undefined} />
          <Tile label="Дэд ажил" value={sub.total ? `${sub.done}/${sub.total}` : '—'} percent={sub.total ? (sub.done / sub.total) * 100 : undefined}
            note={sub.total ? undefined : 'нэмэх ›'} />
          <Tile label="Төсөв" value={task.budget ? `${formatMoney(task.budget)} ₮` : '—'}
            note={money.planned ? `дэд: ${formatMoney(money.planned)} ₮` : undefined} tone={money.over ? 'bad' : undefined} />
        </div>
        {(postponed || shifted || (!task.done && parentOverdue)) && (
          <div className="chips">
            {!task.done && parentOverdue && <span className="chip over">Дээд хугацаа хэтэрсэн</span>}
            {postponed && <span className="chip warn">Хойшилсон</span>}
            {!postponed && shifted && <span className="chip">Шилжсэн</span>}
          </div>
        )}
      </a>

      {task.history.length > 0 && (
        <details className="hist-d">
          <summary>Хойшлуулсан түүх ({task.history.length})</summary>
          <ul>
            {task.history.map((h, i) => h.type === 'shift' ? (
              <li key={i} className="sys"><span className="mono">{fmtDate(h.fromStart, today)} → {fmtDate(h.toStart, today)}</span> · «{nameOf(h.causeTaskId)}» хойшилсон тул +{days(h.days)}</li>
            ) : (
              <li key={i}><span className="mono">{fmtDate(h.fromEnd, today)} → {fmtDate(h.toEnd, today)}</span> · +{days(h.days)} · {h.reason} <span className="when">({fmtDate(h.on, today)})</span></li>
            ))}
          </ul>
        </details>
      )}

      {(mode === 'idle' || mode === 'more' || mode === 'notes') && (
        <div className="task-actions">
          {!task.done && <button className="act" onClick={() => setMode('postpone')}>Хойшлуулах</button>}
          <button className="act" onClick={() => setMode('edit')}>Хугацаа засах</button>
          <NotesButton count={task.notes.length} open={mode === 'notes'} onClick={() => setMode(mode === 'notes' ? 'idle' : 'notes')} />
          <button className="act more" aria-expanded={mode === 'more'} aria-label="Бусад үйлдэл" onClick={() => setMode(mode === 'more' ? 'idle' : 'more')}>⋯</button>
        </div>
      )}
      {mode === 'more' && (
        <div className="task-actions sub">
          <button className="act" onClick={() => setMode('budget')}>Төсөв засах</button>
          <button className="act danger" onClick={() => setMode('confirm-delete')}>Устгах</button>
        </div>
      )}
      <div className="task-forms">
        {mode === 'notes' && <NotesPanel notes={task.notes} today={today} onChange={(notes) => replace({ ...task, notes })} onClose={close} />}
        {mode === 'postpone' && <PostponeForm goal={container} task={task} today={today} onDone={(ts) => { close(); onTasksChange(ts); }} onCancel={close} />}
        {mode === 'edit' && <EditDatesForm start={task.start} end={task.end} today={today} endKey="end" onSave={(s, e) => { close(); replace({ ...task, start: s, end: e }); }} onCancel={close} />}
        {mode === 'budget' && <BudgetForm label="Ажлын төсөв" value={task.budget} onSave={(n) => { close(); replace({ ...task, budget: n }); }} onCancel={close} />}
        {mode === 'confirm-delete' && (
          <div className="confirm"><span>{sub.total ? `${sub.total} дэд ажилтай нь устгах уу?` : 'Энэ ажлыг устгах уу?'}</span>
            <button className="btn danger small" onClick={() => onTasksChange(container.tasks.filter((t) => t.id !== task.id))}>Тийм, устга</button>
            <button className="btn small" onClick={close}>Болих</button></div>
        )}
      </div>
    </li>
  );
}
