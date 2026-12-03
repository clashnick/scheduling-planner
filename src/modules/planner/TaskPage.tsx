import { useState } from 'react';
import {
  budgetRollup, countTasks, diffDays, durationDays, findPath, formatMoney, goalStats, removeTask, taskState, updateTask,
  type Container, type Goal, type Task,
} from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { BudgetForm, EditDatesForm, PostponeForm } from './forms';
import { CountTile, TaskStatusChip, Tile, goalColor } from './parts';
import { TaskList } from './TaskList';
import { NotesButton, NotesPanel } from './Notes';
import { promptForTask } from '../../../core/ai';
import { Timeline } from './Timeline';
import { days, fmtDate, LEVEL } from './text';

type Mode = 'idle' | 'more' | 'postpone' | 'edit' | 'budget' | 'confirm-delete' | 'notes';

/** A task's own screen: works like a goal screen, one level down. Any depth. */
export function TaskPage({ goal, taskId, today, onChange, signedIn }: {
  goal: Goal; taskId: string; today: string; onChange: (g: Goal) => void; signedIn: boolean;
}) {
  const [mode, setMode] = useState<Mode>('idle');
  const path = findPath(goal.tasks, taskId);
  const task = path?.at(-1);
  if (!path || !task) return <div className="empty"><b>Ажил олдсонгүй</b>Устгагдсан эсвэл холбоос буруу байна.</div>;

  const parent = path.length > 1 ? path[path.length - 2]! : null;
  const lvl = LEVEL[parent ? 'subtask' : 'task'];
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
  const st = taskState(task, today);
  const money = budgetRollup(self);
  const parentHref = parent ? href.taskScreen(goal.id, parent.id) : href.goal(goal.id);

  return (
    <>
      <div className={task.notes.length ? 'sum-card has-notes' : 'sum-card'} style={goalColor(goal)}>
        <div className="sum-head">
          <button className={task.done ? 'ck on' : 'ck'} aria-label={task.done ? 'Дуусаагүй болгох' : 'Дууссан гэж тэмдэглэх'}
            onClick={() => replace({ ...task, done: !task.done, doneOn: task.done ? null : today })}>{task.done ? '✓' : ''}</button>
          <div className="head-meta">
            <TaskStatusChip task={task} today={today} />
            <span className="mono">{fmtDate(task.start, today)} → {fmtDate(task.end, today)}</span>
          </div>
          <NotesButton count={task.notes.length} open={mode === 'notes'} onClick={() => setMode(mode === 'notes' ? 'idle' : 'notes')} />
        </div>
        {mode === 'notes' && <NotesPanel notes={task.notes} today={today} onChange={(notes) => replace({ ...task, notes })} onClose={close}
          makePrompt={() => promptForTask(goal.name, path)} />}
        <Timeline start={task.start} end={task.end} today={today} done={task.done} />
        <div className="tiles">
          <Tile label="Хугацаа" value={days(durationDays(task.start, task.end))}
            note={task.done ? 'дууссан' : st === 'late' ? `${days(-left)} хоцорсон` : st === 'wait' ? 'эхлээгүй' : `${days(left)} үлдсэн`}
            tone={st === 'late' ? 'bad' : st === 'soon' ? 'warn' : undefined} />
          <CountTile note="доор нэмнэ" rows={[{ label: 'Дэд ажил', ...sub }]} />
          <Tile label="Төсөв" value={task.budget ? `${formatMoney(task.budget)} ₮` : '—'}
            note={money.planned ? `дэд: ${formatMoney(money.planned)} ₮` : undefined} tone={money.over ? 'bad' : undefined} />
        </div>
        {task.detail && <p className="detail">{task.detail}</p>}
        {s.plannedOverrun > 0 && <div className="banner">Дэд ажлууд энэ ажлын дуусах өдрөөс <b>{days(s.plannedOverrun)}</b> хэтэрч байна.</div>}
        {task.history.length > 0 && (
          <details className="hist-d"><summary>Хойшлуулсан түүх ({task.history.length})</summary><ul>
            {task.history.map((h, i) => h.type === 'shift'
              ? <li key={i} className="sys"><span className="mono">{fmtDate(h.fromStart, today)} → {fmtDate(h.toStart, today)}</span> · +{days(h.days)} шилжсэн</li>
              : <li key={i}><span className="mono">{fmtDate(h.fromEnd, today)} → {fmtDate(h.toEnd, today)}</span> · +{days(h.days)} · {h.reason}</li>)}
          </ul></details>
        )}
        {(mode === 'idle' || mode === 'more' || mode === 'notes') && (
          <div className="task-actions">
            {!task.done && <button className="act" onClick={() => setMode('postpone')}>Хойшлуулах</button>}
            <button className="act" onClick={() => setMode('edit')}>Хугацаа засах</button>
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
          {mode === 'postpone' && <PostponeForm goal={siblings} task={task} today={today} onDone={(ts) => { close(); setSiblings(ts); }} onCancel={close} />}
          {mode === 'edit' && <EditDatesForm start={task.start} end={task.end} today={today} endKey="end" onSave={(st2, en) => { close(); replace({ ...task, start: st2, end: en }); }} onCancel={close} />}
          {mode === 'budget' && <BudgetForm label="Ажлын төсөв" value={task.budget} onSave={(n) => { close(); replace({ ...task, budget: n }); }} onCancel={close} />}
          {mode === 'confirm-delete' && (
            <div className="confirm"><span>{sub.total ? `${sub.total} дэд ажилтай нь устгах уу?` : `Энэ ${lvl.acc} устгах уу?`}</span>
              <button className="btn danger small" onClick={() => { onChange({ ...goal, tasks: removeTask(goal.tasks, task.id) }); window.location.replace(parentHref); }}>Тийм, устга</button>
              <button className="btn small" onClick={close}>Болих</button></div>
          )}
        </div>
      </div>

      <TaskList goalId={goal.id} container={self} parentStart={task.start} color={`var(--g${goal.color % 6})`} today={today}
        focusTaskId={null} level="subtask" emptyText={`Энэ ${lvl.acc} жижиг алхмуудад хуваахын тулд дэд ажил нэмнэ үү.`}
        onTasksChange={(tasks) => replace({ ...task, tasks })} ai={{ enabled: signedIn, goal: goal.name, parent: task.name, parentPath: path.map((x) => x.name), parentPathTasks: path }} />
    </>
  );
}
