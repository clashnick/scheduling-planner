import { useState } from 'react';
import { budgetRollup, countBelow, formatMoney, goalStats, isGoalComplete, isGoalOverdue, notesBelow, type Category, type Goal, type Note } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { ColorSwatches, nextFreeColor } from './ColorSwatches';
import { GoalForm, type NewGoal } from './forms';
import { NotesButton, NotesChip, NotesPanel } from './Notes';
import { Timeline } from './Timeline';
import { CountTile, DeadlineChip, Tile, goalColor } from './parts';
import { days, fmtDate } from './text';

/** Goal cards for one type, with "+ Зорилго нэмэх". */
export function GoalsPage({ goals, allGoals, categoryId, categories, today, onCreate, onColorChange, onNotesChange }: {
  goals: Goal[]; allGoals: Goal[]; categoryId: string; categories: Category[]; today: string;
  onCreate: (g: NewGoal) => void; onColorChange: (goalId: string, color: number) => void;
  onNotesChange: (goalId: string, notes: Note[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [recolor, setRecolor] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  return (
    <>
      <div className="head-row">
        <h2>Зорилгууд</h2>
        <button className="btn primary" onClick={() => setAdding((v) => !v)}>+ Зорилго нэмэх</button>
      </div>
      {adding && <GoalForm today={today} categories={categories} defaultCategoryId={categoryId} defaultColor={nextFreeColor(allGoals.map((g) => g.color))}
        onCreate={(g) => { setAdding(false); onCreate(g); }} onCancel={() => setAdding(false)} />}
      {!goals.length ? (
        <div className="empty"><b>Зорилго алга байна</b>Эхний зорилгоо нэмээд, дуусах хугацааг нь тавина уу.</div>
      ) : (
        <div className="goals">
          {goals.map((g) => {
            const s = goalStats(g, today);
            const m = budgetRollup(g);
            return (
              <div key={g.id} className={['goal', isGoalOverdue(g, today) && 'st-over', g.notes.length > 0 && 'has-notes'].filter(Boolean).join(' ')} style={goalColor(g)}>
                <div className="goal-head two">
                  <a className="goal-title" href={href.goal(g.id)}><h3>{g.name}</h3></a>
                  <NotesButton onDark count={g.notes.length} open={notesFor === g.id} onClick={() => setNotesFor(notesFor === g.id ? null : g.id)} />
                  <div className="goal-sub">
                    <span className="mono">→ {fmtDate(g.deadline, today)}</span>
                    <button type="button" className="icon-btn head-btn" aria-label="Өнгө солих" aria-expanded={recolor === g.id}
                      onClick={() => setRecolor(recolor === g.id ? null : g.id)}><PaletteIcon /></button>
                  </div>
                </div>
                {notesFor === g.id && (
                  <NotesPanel notes={g.notes} today={today} onChange={(n) => onNotesChange(g.id, n)} onClose={() => setNotesFor(null)} />
                )}
                {recolor === g.id && (
                  <div className="recolor"><ColorSwatches value={g.color} onChange={(c) => { onColorChange(g.id, c); setRecolor(null); }} /></div>
                )}
                <a className="goal-main" href={href.goal(g.id)}>
                  <div className="goal-body">
                  <div className="meta">
                    <DeadlineChip stats={s} complete={isGoalComplete(g)} />
                    {s.plannedOverrun > 0 && <span className="chip warn">+{days(s.plannedOverrun)} хэтэрнэ</span>}
                    {s.late > 0 && <span className="chip late">{s.late} ажил хоцорсон</span>}
                    {s.soon > 0 && <span className="chip soon">{s.soon} ажил дөхсөн</span>}
                    <NotesChip count={g.notes.length + notesBelow(g.tasks)} />
                  </div>
                  <Timeline start={g.start} end={g.deadline} today={today} done={isGoalComplete(g)} compact />
                  <div className="tiles">
                    <CountTile note="ажил алга" rows={[{ label: 'Ажил', done: s.done, total: s.total }, { label: 'Дэд ажил', ...countBelow(g.tasks) }]} />
                    <Tile label="Хоцорсон" value={String(s.late)} note={s.soon ? `${s.soon} дөхсөн` : undefined}
                      tone={s.late ? 'bad' : s.soon ? 'warn' : undefined} />
                    <Tile label="Төсөв" value={`${formatMoney(m.planned)} ₮`} percent={m.cap ? m.percent : undefined}
                      note={m.over ? `${formatMoney(m.overBy)} хэтэрсэн` : m.cap ? `/ ${formatMoney(m.cap)}` : undefined} tone={m.over ? 'bad' : undefined} />
                  </div>
                  <div className="next">
                    {s.nextTask ? <>Дараагийн: <b>{s.nextTask.name}</b> <span className="mono">{fmtDate(s.nextTask.start, today)}–{fmtDate(s.nextTask.end, today)}</span></>
                      : s.total ? 'Бүх ажил дууссан ✓' : 'Ажил нэмээгүй байна'}
                  </div>
                  </div>
                </a>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

const PaletteIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.9-.7-1.3-.7-2.1 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="7.5" cy="11" r="1.3" fill="currentColor" /><circle cx="10.5" cy="7.5" r="1.3" fill="currentColor" /><circle cx="15" cy="7.8" r="1.3" fill="currentColor" />
  </svg>
);
