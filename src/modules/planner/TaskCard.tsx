import { useState } from 'react';
import { diffDays, durationDays, formatMoney, isGoalOverdue, taskState, type Goal, type Task } from '../../../core/planner';
import { BudgetForm, PostponeForm } from './forms';
import { TaskStatusChip } from './parts';
import { days, fmtDate } from './text';

type Mode = 'idle' | 'postpone' | 'budget' | 'confirm-delete';

export function TaskCard({ goal, task, today, flash, color, onGoalChange }: { goal: Goal; task: Task; today: string; flash: boolean; color: string; onGoalChange: (g: Goal) => void }) {
  const [mode, setMode] = useState<Mode>('idle');
  const st = taskState(task, today);
  const left = diffDays(task.end, today);
  const postponed = task.history.some((h) => h.type === 'postpone');
  const shifted = task.history.some((h) => h.type === 'shift');
  const nameOf = (id: string) => goal.tasks.find((t) => t.id === id)?.name ?? '—';
  const replaceTask = (t: Task) => onGoalChange({ ...goal, tasks: goal.tasks.map((x) => (x.id === t.id ? t : x)) });

  const cls = ['task', task.done && 'done', st === 'soon' && 'st-soon', st === 'late' && 'st-late', flash && 'flash'].filter(Boolean).join(' ');
  return (
    <li className={cls} id={`task-${task.id}`} style={{ '--c': color } as React.CSSProperties}>
      <div className="top-line">
        <h3>{task.name}</h3>
        <div className="chips">
          <TaskStatusChip task={task} today={today} />
          {!task.done && isGoalOverdue(goal, today) && <span className="chip over">Зорилгын хугацаа хэтэрсэн</span>}
          {postponed && <span className="chip warn">Хойшилсон</span>}
          {!postponed && shifted && <span className="chip">Шилжсэн</span>}
        </div>
      </div>
      <div className="dates">
        <span>{fmtDate(task.start, today)} → {fmtDate(task.end, today)}</span>
        <span className="len">{days(durationDays(task.start, task.end))}
          {!task.done && st !== 'late' && st !== 'wait' && ` · ${left === 0 ? 'өнөөдөр дуусна' : `${days(left)} үлдсэн`}`}</span>
      </div>
      <div className="stamps">
        <span>Төсөв: <b>{task.budget ? `${formatMoney(task.budget)} ₮` : 'тавиагүй'}</b></span>
        <span>Оруулсан: <b>{fmtDate(task.createdOn, today)}</b></span>
        {task.done && task.doneOn && (
          <span>Хийгдсэн: <b>{fmtDate(task.doneOn, today)}</b>{task.doneOn > task.end && ` (+${days(diffDays(task.doneOn, task.end))} хоцорсон)`}</span>
        )}
      </div>
      {task.detail && <p className="detail">{task.detail}</p>}
      {task.history.length > 0 && (
        <div className="hist"><h4>Хойшлуулсан түүх</h4><ul>
          {task.history.map((h, i) => h.type === 'shift' ? (
            <li key={i} className="sys"><span className="mono">{fmtDate(h.fromStart, today)}–{fmtDate(h.fromEnd, today)} → {fmtDate(h.toStart, today)}–{fmtDate(h.toEnd, today)}</span> · «{nameOf(h.causeTaskId)}» хойшилсон тул +{days(h.days)} шилжсэн</li>
          ) : (
            <li key={i}><span className="mono">{fmtDate(h.fromEnd, today)} → {fmtDate(h.toEnd, today)}</span> · +{days(h.days)} · {h.reason} <span className="when">({fmtDate(h.on, today)})</span></li>
          ))}
        </ul></div>
      )}
      {mode === 'postpone' && <PostponeForm goal={goal} task={task} today={today} onDone={(g) => { setMode('idle'); onGoalChange(g); }} onCancel={() => setMode('idle')} />}
      {mode === 'budget' && <BudgetForm label="Ажлын төсөв" value={task.budget} onSave={(n) => { setMode('idle'); replaceTask({ ...task, budget: n }); }} onCancel={() => setMode('idle')} />}
      {mode === 'confirm-delete' && (
        <div className="confirm"><span>Энэ ажлыг устгах уу?</span>
          <button className="btn danger small" onClick={() => onGoalChange({ ...goal, tasks: goal.tasks.filter((t) => t.id !== task.id) })}>Тийм, устга</button>
          <button className="btn small" onClick={() => setMode('idle')}>Болих</button></div>
      )}
      {mode === 'idle' && (
        <div className="row">
          {!task.done && <button className="btn small" onClick={() => setMode('postpone')}>Хойшлуулах</button>}
          <button className="btn small" onClick={() => replaceTask({ ...task, done: !task.done, doneOn: task.done ? null : today })}>
            {task.done ? 'Дуусаагүй болгох' : 'Дууссан гэж тэмдэглэх'}</button>
          <button className="btn small text" onClick={() => setMode('budget')}>Төсөв засах</button>
          <button className="btn small text" onClick={() => setMode('confirm-delete')}>Устгах</button>
        </div>
      )}
    </li>
  );
}
