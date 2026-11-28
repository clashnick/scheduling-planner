import { useState } from 'react';
import { countTasks, goalStats, sortTasks, taskState, updateTask, type Goal, type Task } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { goalColor } from './parts';
import { Timeline } from './Timeline';
import { fmtDate } from './text';

const pill = {
  done: ['ok', 'дууссан'], late: ['late', 'хоцорсон'], soon: ['soon', 'дөхсөн'], live: ['live', 'хийгдэж байна'], wait: ['', 'хүлээгдэж буй'],
} as const;

/** Card tree: the whole goal top to bottom, one small card per task, curved branch lines. */
export function TreePage({ goal, today, onChange }: { goal: Goal; today: string; onChange: (g: Goal) => void }) {
  const s = goalStats(goal, today);
  const all = countTasks(goal.tasks);
  const toggleDone = (t: Task) =>
    onChange({ ...goal, tasks: updateTask(goal.tasks, t.id, (x) => ({ ...x, done: !x.done, doneOn: x.done ? null : today })) });
  return (
    <div className="ctree" style={goalColor(goal)}>
      <a className="ctree-root" href={href.goal(goal.id)}>
        <b>{goal.name}</b>
        <Timeline start={goal.start} end={goal.deadline} today={today} compact />
        <span className="ctree-sum">{all.done} / {all.total} дууссан · {s.daysLeft >= 0 ? `${s.daysLeft} хоног үлдсэн` : `${-s.daysLeft} хоног хэтэрсэн`}</span>
      </a>
      {goal.tasks.length
        ? <Branch goal={goal} tasks={goal.tasks} today={today} onToggle={toggleDone} />
        : <div className="empty" style={{ marginTop: 12 }}><b>Ажил алга</b>Зорилгын дэлгэцээс ажил нэмнэ үү.</div>}
    </div>
  );
}

function Branch({ goal, tasks, today, onToggle }: { goal: Goal; tasks: Task[]; today: string; onToggle: (t: Task) => void }) {
  return (
    <ul className="cbranch">
      {sortTasks(tasks).map((t) => <Node key={t.id} goal={goal} task={t} today={today} onToggle={onToggle} />)}
    </ul>
  );
}

function Node({ goal, task, today, onToggle }: { goal: Goal; task: Task; today: string; onToggle: (t: Task) => void }) {
  const [open, setOpen] = useState(true);
  const kids = task.tasks.length > 0;
  const c = countTasks(task.tasks);
  const st = taskState(task, today);
  const [cls, label] = pill[st];
  return (
    <li>
      <div className={`cnode st-${st}`}>
        <div className="cnode-row">
          <button className={task.done ? 'ck on' : 'ck'} aria-label={task.done ? 'Дуусаагүй болгох' : 'Дууссан'} onClick={() => onToggle(task)}>{task.done ? '✓' : ''}</button>
          <a className="cnode-name" href={href.taskScreen(goal.id, task.id)}>{task.name}</a>
          <span className={`chip ${cls}`}>{label}</span>
          {kids && <button className="icon-btn cnode-tgl" aria-expanded={open} aria-label={open ? 'Хураах' : 'Дэлгэх'} onClick={() => setOpen(!open)}>{open ? '▾' : '▸'}</button>}
        </div>
        <div className="cnode-row sub">
          <span className="mono">{fmtDate(task.start, today)}–{fmtDate(task.end, today)}</span>
          {kids && <>
            <span className="cnode-bar"><b style={{ width: `${Math.round((c.done / c.total) * 100)}%` }} /></span>
            <span className="mono">{c.done}/{c.total}</span>
          </>}
        </div>
      </div>
      {kids && open && <Branch goal={goal} tasks={task.tasks} today={today} onToggle={onToggle} />}
    </li>
  );
}
