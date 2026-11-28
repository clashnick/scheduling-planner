import { useEffect, useState } from 'react';
import { goalStats, isGoalComplete, type Goal } from '../../../core/planner';
import { BudgetForm, EditDatesForm, ExtendForm } from './forms';
import { BudgetBar, DeadlineChip, ProgressBar, goalColor } from './parts';
import { TaskList } from './TaskList';
import { Timeline } from './Timeline';
import { days, fmtDate } from './text';

type Mode = 'idle' | 'extend' | 'edit' | 'budget' | 'confirm-delete';

export function GoalPage({ goal, today, focusTaskId, onChange, onDelete }: {
  goal: Goal | undefined; today: string; focusTaskId: string | null;
  onChange: (g: Goal) => void; onDelete: (id: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('idle');
  useEffect(() => {
    if (focusTaskId) document.getElementById(`task-${focusTaskId}`)?.scrollIntoView({ block: 'center' });
  }, [focusTaskId]);

  if (!goal) return <div className="empty"><b>Зорилго олдсонгүй</b>Устгагдсан эсвэл холбоос буруу байна.</div>;

  const s = goalStats(goal, today);
  const close = () => setMode('idle');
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
        {s.plannedOverrun > 0 && s.lastEnd && (
          <div className="banner">Төлөвлөсөн ажлууд зорилгын дуусах хугацаанаас (<span className="mono">{fmtDate(goal.deadline, today)}</span>) <b>{days(s.plannedOverrun)}</b> хэтэрч байна. Сүүлийн ажил <span className="mono">{fmtDate(s.lastEnd, today)}</span> хүртэл.</div>
        )}
        {mode === 'idle' && (
          <div className="row">
            <button className="btn small" onClick={() => setMode('extend')}>Хугацаа сунгах</button>
            <button className="btn small" onClick={() => setMode('edit')}>Хугацаа засах</button>
            <button className="btn small text" onClick={() => setMode('budget')}>Төсөв</button>
            <button className="btn small text" onClick={() => setMode('confirm-delete')}>Устгах</button>
          </div>
        )}
        {mode === 'extend' && <ExtendForm goal={goal} today={today} onDone={(g) => { close(); onChange(g); }} onCancel={close} />}
        {mode === 'edit' && <EditDatesForm start={goal.start} end={goal.deadline} today={today} endKey="deadline" onSave={(st, en) => { close(); onChange({ ...goal, start: st, deadline: en }); }} onCancel={close} />}
        {mode === 'budget' && <BudgetForm label="Зорилгын нийт төсөв" value={goal.budget} onSave={(n) => { close(); onChange({ ...goal, budget: n }); }} onCancel={close} />}
        {mode === 'confirm-delete' && (
          <div className="confirm"><span>Зорилгыг бүх ажилтай нь устгах уу?</span>
            <button className="btn danger small" onClick={() => onDelete(goal.id)}>Тийм, устга</button>
            <button className="btn small" onClick={close}>Болих</button></div>
        )}
      </div>

      {goal.extensions.length > 0 && (
        <div className="hist" style={{ marginBottom: 18 }}><h4>Зорилгын хугацаа сунгасан түүх</h4><ul>
          {goal.extensions.map((e, i) => (
            <li key={i}><span className="mono">{fmtDate(e.fromDeadline, today)} → {fmtDate(e.toDeadline, today)}</span> · +{days(e.days)} · {e.reason} <span className="when">({fmtDate(e.on, today)})</span></li>
          ))}
        </ul></div>
      )}

      <TaskList goalId={goal.id} container={goal} parentStart={goal.start} color={`var(--g${goal.color % 6})`} today={today}
        focusTaskId={focusTaskId} title="Ажлууд" emptyText="Ажлуудаа дарааллаар нь нэмнэ үү. Ажил дээр дарвал дотор нь дэд ажил нэмж болно."
        onTasksChange={(tasks) => onChange({ ...goal, tasks })} />
    </>
  );
}
