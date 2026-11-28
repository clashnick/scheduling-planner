import { useEffect, useState } from 'react';
import { goalStats, isGoalComplete, sortTasks, type Goal, type Task } from '../../../core/planner';
import { BudgetForm, ExtendForm, TaskForm } from './forms';
import { BudgetBar, DeadlineChip, ProgressBar, goalColor } from './parts';
import { TaskCard } from './TaskCard';
import { Timeline } from './Timeline';
import { days, fmtDate } from './text';

type Mode = 'idle' | 'add-task' | 'extend' | 'budget' | 'confirm-delete';

export function GoalPage({ goal, today, focusTaskId, onChange, onDelete }: {
  goal: Goal | undefined; today: string; focusTaskId: string | null;
  onChange: (g: Goal) => void; onDelete: (id: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('idle');
  useEffect(() => {
    if (focusTaskId) document.getElementById(`task-${focusTaskId}`)?.scrollIntoView({ block: 'center' });
  }, [focusTaskId]);

  if (!goal) return (<><div className="empty"><b>Зорилго олдсонгүй</b>Устгагдсан эсвэл холбоос буруу байна.</div></>);

  const s = goalStats(goal, today);
  const tasks = sortTasks(goal.tasks);
  const addTask = (t: Pick<Task, 'name' | 'detail' | 'start' | 'end' | 'budget'>) => {
    setMode('idle');
    onChange({ ...goal, tasks: [...goal.tasks, { ...t, id: crypto.randomUUID(), done: false, doneOn: null, createdOn: today, history: [] }] });
  };

  return (
    <>
      <div className="gh gh-card" style={goalColor(goal)}>
        <Timeline start={goal.start} end={goal.deadline} today={today} />
        <div className="meta">
          <span className="chip mono">Дуусах: {fmtDate(goal.deadline, today)}</span>
          <DeadlineChip stats={s} complete={isGoalComplete(goal)} />
          <span className="muted">{s.done} / {s.total} ажил дууссан</span>
        </div>
        <ProgressBar percent={s.percent} />
        <BudgetBar goal={goal} />
        {mode !== 'budget' && <div><button className="btn small text" onClick={() => setMode('budget')}>Нийт төсөв засах</button></div>}
        {s.plannedOverrun > 0 && s.lastEnd && (
          <div className="banner">Төлөвлөсөн ажлууд зорилгын дуусах хугацаанаас (<span className="mono">{fmtDate(goal.deadline, today)}</span>) <b>{days(s.plannedOverrun)}</b> хэтэрч байна. Сүүлийн ажил <span className="mono">{fmtDate(s.lastEnd, today)}</span> хүртэл.</div>
        )}
      </div>

      {mode === 'budget' && <div className="panel"><BudgetForm label="Зорилгын нийт төсөв" value={goal.budget} onSave={(n) => { setMode('idle'); onChange({ ...goal, budget: n }); }} onCancel={() => setMode('idle')} /></div>}
      {mode === 'extend' && <div className="panel"><ExtendForm goal={goal} today={today} onDone={(g) => { setMode('idle'); onChange(g); }} onCancel={() => setMode('idle')} /></div>}

      {goal.extensions.length > 0 && (
        <div className="hist" style={{ marginBottom: 18 }}><h4>Зорилгын хугацаа сунгасан түүх</h4><ul>
          {goal.extensions.map((e, i) => (
            <li key={i}><span className="mono">{fmtDate(e.fromDeadline, today)} → {fmtDate(e.toDeadline, today)}</span> · +{days(e.days)} · {e.reason} <span className="when">({fmtDate(e.on, today)})</span></li>
          ))}
        </ul></div>
      )}

      <div className="head-row">
        <h2>Ажлууд</h2>
        <div className="row">
          <button className="btn primary" onClick={() => setMode(mode === 'add-task' ? 'idle' : 'add-task')}>+ Ажил нэмэх</button>
          {mode !== 'extend' && <button className="btn" onClick={() => setMode('extend')}>Хугацаа сунгах</button>}
          {mode === 'confirm-delete' ? (
            <span className="confirm"><span>Зорилгыг бүх ажилтай нь устгах уу?</span>
              <button className="btn danger small" onClick={() => onDelete(goal.id)}>Тийм, устга</button>
              <button className="btn small" onClick={() => setMode('idle')}>Болих</button></span>
          ) : <button className="btn text" onClick={() => setMode('confirm-delete')}>Зорилго устгах</button>}
        </div>
      </div>

      {mode === 'add-task' && <TaskForm goal={goal} today={today} onCreate={addTask} onCancel={() => setMode('idle')} />}
      {tasks.length > 0 && (
        <div className="key">
          <span style={{ '--k': 'var(--y)' } as React.CSSProperties}><i />Үлдсэн хугацаа ажлын 1/3-аас бага</span>
          <span style={{ '--k': 'var(--bad)' } as React.CSSProperties}><i />Ажлын хугацаа хэтэрсэн</span>
          <span style={{ '--k': 'var(--p)' } as React.CSSProperties}><i />Зорилгын хугацаа хэтэрсэн</span>
        </div>
      )}
      {!tasks.length ? (
        <div className="empty"><b>Энэ зорилгод ажил алга</b>Ажлуудаа дарааллаар нь, хугацаатай нь нэмнэ үү. Ажил хойшилбол дараагийн ажлууд өөрөө шилжинэ.</div>
      ) : (
        <ol className="tasks">
          {tasks.map((t) => <TaskCard color={`var(--g${goal.color % 6})`} key={t.id} goal={goal} task={t} today={today} flash={t.id === focusTaskId} onGoalChange={onChange} />)}
        </ol>
      )}
    </>
  );
}
