import { useState } from 'react';
import { goalStats, isGoalComplete, isGoalOverdue, type Goal } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { ColorSwatches, nextFreeColor } from './ColorSwatches';
import { GoalForm, type NewGoal } from './forms';
import { Timeline } from './Timeline';
import { BudgetBar, DeadlineChip, ProgressBar, goalColor } from './parts';
import { days, fmtDate } from './text';

export function GoalsPage({ goals, today, onCreate, onColorChange }: { goals: Goal[]; today: string; onCreate: (g: NewGoal) => void; onColorChange: (goalId: string, color: number) => void }) {
  const [adding, setAdding] = useState(false);
  const [recolor, setRecolor] = useState<string | null>(null);
  return (
    <>
      <div className="head-row">
        <span className="subtle">{goals.length ? `${goals.length} зорилго` : ''}</span>
        <button className="btn primary" onClick={() => setAdding((v) => !v)}>+ Зорилго нэмэх</button>
      </div>
      {adding && <GoalForm today={today} defaultColor={nextFreeColor(goals.map((g) => g.color))} onCreate={(g) => { setAdding(false); onCreate(g); }} onCancel={() => setAdding(false)} />}
      {!goals.length ? (
        <div className="empty"><b>Зорилго алга байна</b>Эхний зорилгоо нэмээд, дуусах хугацааг нь тавина уу. Зорилго дээр дарвал доторх ажлууд карт хэлбэрээр гарна.</div>
      ) : (
        <div className="goals">
          {goals.map((g) => {
            const s = goalStats(g, today);
            return (
              <div key={g.id} className={isGoalOverdue(g, today) ? 'goal st-over' : 'goal'} style={goalColor(g)}>
                <div className="goal-head">
                  <a href={href.goal(g.id)}><h3>{g.name}</h3></a>
                  <span className="mono">→ {fmtDate(g.deadline, today)}</span>
                  <button type="button" className="icon-btn head-btn" aria-label="Өнгө солих" aria-expanded={recolor === g.id}
                    onClick={() => setRecolor(recolor === g.id ? null : g.id)}><PaletteIcon /></button>
                </div>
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
                  </div>
                  <Timeline start={g.start} end={g.deadline} today={today} compact />
                  <ProgressBar percent={s.percent} />
                  <div className="count"><span>{s.done} / {s.total} ажил</span><span>{s.percent}%</span></div>
                  <div className="next">
                    {s.nextTask ? <>Дараагийн ажил: {s.nextTask.name} <span className="mono">({fmtDate(s.nextTask.start, today)}–{fmtDate(s.nextTask.end, today)})</span></>
                      : s.total ? 'Бүх ажил дууссан' : 'Ажил нэмээгүй байна'}
                  </div>
                  </div>
                </a>
                <BudgetBar goal={g} />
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
