import { useEffect, useState } from 'react';
import { budgetRollup, countBelow, formatMoney, goalStats, isGoalComplete, type Category, type Goal } from '../../../core/planner';
import { CategoryChips } from './CategoryForm';
import { BudgetForm, EditDatesForm, ExtendForm } from './forms';
import { CountTile, DeadlineChip, Tile, goalColor } from './parts';
import { TaskList } from './TaskList';
import { NotesButton, NotesPanel } from './Notes';
import { Timeline } from './Timeline';
import { nameOf, type Friend } from '../../../core/social';
import { UsersIcon } from '../../app/icons';
import { SharePanel } from '../social/SharePanel';
import { days, fmtDate } from './text';

type Mode = 'idle' | 'more' | 'move' | 'extend' | 'edit' | 'budget' | 'confirm-delete' | 'notes' | 'share';

/** Accountability partners for this goal. */
export type Sharing = {
  signedIn: boolean; friends: Friend[]; sharedWith: string[];
  onToggle: (userId: string, on: boolean) => Promise<boolean>;
};

export function GoalPage({ goal, categories, today, focusTaskId, onChange, onDelete, sharing }: {
  goal: Goal | undefined; categories: Category[]; today: string; focusTaskId: string | null;
  onChange: (g: Goal) => void; onDelete: (id: string) => void; sharing: Sharing;
}) {
  const [mode, setMode] = useState<Mode>('idle');
  useEffect(() => {
    if (focusTaskId) document.getElementById(`task-${focusTaskId}`)?.scrollIntoView({ block: 'center' });
  }, [focusTaskId]);

  if (!goal) return <div className="empty"><b>Зорилго олдсонгүй</b>Устгагдсан эсвэл холбоос буруу байна.</div>;

  const s = goalStats(goal, today);
  const money = budgetRollup(goal);
  const close = () => setMode('idle');
  return (
    <>
      <div className={goal.notes.length ? 'sum-card has-notes' : 'sum-card'} style={goalColor(goal)}>
        <div className="sum-head">
          <div className="head-meta">
            <DeadlineChip stats={s} complete={isGoalComplete(goal)} />
            <span className="mono">{fmtDate(goal.start, today)} → {fmtDate(goal.deadline, today)}</span>
          </div>
          <NotesButton count={goal.notes.length} open={mode === 'notes'} onClick={() => setMode(mode === 'notes' ? 'idle' : 'notes')} />
        </div>
        {mode === 'notes' && <NotesPanel notes={goal.notes} today={today} onChange={(notes) => onChange({ ...goal, notes })} onClose={close} />}
        {sharing.sharedWith.length > 0 && mode !== 'share' && (
          <button className="watchers" onClick={() => setMode('share')}>
            <UsersIcon size={16} />
            <span>{watcherNames(sharing)} харж байна</span>
          </button>
        )}
        <Timeline start={goal.start} end={goal.deadline} today={today} done={isGoalComplete(goal)} />
        <div className="tiles">
          <Tile label="Хугацаа" value={s.daysLeft >= 0 ? days(s.daysLeft) : `${days(-s.daysLeft)}`}
            note={s.daysLeft >= 0 ? 'үлдсэн' : 'хэтэрсэн'} tone={s.daysLeft < 0 && !isGoalComplete(goal) ? 'bad' : s.daysLeft <= 7 ? 'warn' : undefined} />
          <CountTile note="ажил алга" rows={[{ label: 'Ажил', done: s.done, total: s.total }, { label: 'Дэд ажил', ...countBelow(goal.tasks) }]} />
          <Tile label="Төсөв" value={`${formatMoney(money.planned)} ₮`}
            percent={money.cap ? money.percent : undefined}
            note={money.over ? `${formatMoney(money.overBy)} ₮ хэтэрсэн` : money.cap ? `/ ${formatMoney(money.cap)} ₮` : 'нийт тавиагүй'}
            tone={money.over ? 'bad' : undefined} />
        </div>
        {s.plannedOverrun > 0 && s.lastEnd && (
          <div className="banner">Ажлууд дуусах хугацаанаас <b>{days(s.plannedOverrun)}</b> хэтэрч байна (сүүлийнх нь <span className="mono">{fmtDate(s.lastEnd, today)}</span>).</div>
        )}
        {(mode === 'idle' || mode === 'more' || mode === 'notes') && (
          <div className="task-actions">
            <button className="act" onClick={() => setMode('extend')}>Хугацаа сунгах</button>
            <button className="act" onClick={() => setMode('edit')}>Хугацаа засах</button>
            <button className="act more" aria-expanded={mode === 'more'} aria-label="Бусад үйлдэл" onClick={() => setMode(mode === 'more' ? 'idle' : 'more')}>⋯</button>
          </div>
        )}
        {mode === 'more' && (
          <div className="task-actions sub">
            <button className="act" onClick={() => setMode('share')}>Найзтай хуваалцах</button>
            <button className="act" onClick={() => setMode('move')}>Төрөл солих</button>
            <button className="act" onClick={() => setMode('budget')}>Төсөв засах</button>
            <button className="act danger" onClick={() => setMode('confirm-delete')}>Устгах</button>
          </div>
        )}
        <div className="task-forms">
          {mode === 'share' && <SharePanel friends={sharing.friends} sharedWith={sharing.sharedWith} signedIn={sharing.signedIn} onToggle={sharing.onToggle} onClose={close} />}
          {mode === 'move' && (
            <div className="pp"><label className="subtle">Аль төрөлд шилжүүлэх вэ?</label>
              <CategoryChips categories={categories} value={goal.categoryId} onChange={(id) => { close(); onChange({ ...goal, categoryId: id }); }} />
              <div className="row"><button className="btn small" onClick={close}>Болих</button></div></div>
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
      </div>

      {goal.extensions.length > 0 && (
        <details className="hist-d" style={{ marginBottom: 18 }}><summary>Хугацаа сунгасан түүх ({goal.extensions.length})</summary><ul>
          {goal.extensions.map((e, i) => (
            <li key={i}><span className="mono">{fmtDate(e.fromDeadline, today)} → {fmtDate(e.toDeadline, today)}</span> · +{days(e.days)} · {e.reason} <span className="when">({fmtDate(e.on, today)})</span></li>
          ))}
        </ul></details>
      )}

      <TaskList goalId={goal.id} container={goal} parentStart={goal.start} color={`var(--g${goal.color % 6})`} today={today}
        focusTaskId={focusTaskId} level="task" emptyText="Ажлуудаа дарааллаар нь нэмнэ үү. Ажил дээр дарвал дотор нь дэд ажил нэмж болно."
        onTasksChange={(tasks) => onChange({ ...goal, tasks })} ai={{ enabled: sharing.signedIn, goal: goal.name }} />
    </>
  );
}

/** "Бат, Дорж" or "Бат болон 2 найз". */
function watcherNames(s: Sharing): string {
  const names = s.sharedWith.map((id) => s.friends.find((f) => f.profile.id === id)).filter(Boolean).map((f) => nameOf(f!.profile));
  if (!names.length) return `${s.sharedWith.length} найз`;
  return names.length <= 2 ? names.join(', ') : `${names[0]} болон ${names.length - 1} найз`;
}
