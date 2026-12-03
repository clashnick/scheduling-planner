import { useState } from 'react';
import { SparkIcon } from '../../app/icons';
import { href } from '../../app/useHashRoute';
import { AiPlanPanel } from '../ai/AiPlanPanel';
import { isGoalOverdue, sortTasks, taskState, type Container, type Task } from '../../../core/planner';
import { TaskForm, type NewTask } from './forms';
import { TaskCard } from './TaskCard';

/** "Ажлууд" section: the same list, add form and legend for a goal's tasks or a task's subtasks. */
export function TaskList({ goalId, container, parentStart, color, today, focusTaskId, title, emptyText, onTasksChange, ai }: {
  goalId: string; container: Container; parentStart: string; color: string; today: string;
  focusTaskId: string | null; title: string; emptyText: string; onTasksChange: (tasks: Task[]) => void;
  /** AI planning for this list (needs sign-in): the goal name, and the task when planning subtasks. */
  ai?: { enabled: boolean; goal: string; parent?: string } | undefined;
}) {
  const [adding, setAdding] = useState(false);
  const [planning, setPlanning] = useState(false);
  const tasks = sortTasks(container.tasks);
  // the colour key explains card borders; show it only for colours actually on screen (QA-01: it read like a status)
  const states = new Set(tasks.map((t) => taskState(t, today)));
  const add = (t: NewTask) => {
    setAdding(false);
    onTasksChange([...container.tasks, { ...t, id: crypto.randomUUID(), done: false, doneOn: null, createdOn: today, history: [], notes: [], tasks: [] }]);
  };
  return (
    <>
      <div className="head-row">
        <h2>{title}</h2>
        <div className="row">
          {ai && (
            <button className={planning ? 'btn ai-btn on' : 'btn ai-btn'} aria-expanded={planning}
              onClick={() => { setPlanning((v) => !v); setAdding(false); }}><SparkIcon size={18} />AI</button>
          )}
          <button className="btn primary" onClick={() => { setAdding((v) => !v); setPlanning(false); }}>+ Ажил нэмэх</button>
        </div>
      </div>
      {planning && ai && (ai.enabled ? (
        <AiPlanPanel goal={ai.goal} parent={ai.parent} range={{ start: parentStart, end: container.deadline }} today={today}
          existing={container.tasks.map((t) => t.name)}
          onAdd={(t) => { setPlanning(false); onTasksChange([...container.tasks, ...t]); }} onClose={() => setPlanning(false)} />
      ) : (
        <div className="banner">AI төлөвлөгөө ашиглахын тулд <a href={href.auth}>нэвтэрнэ үү</a>. Интернэт холболт хэрэгтэй.</div>
      ))}
      {adding && <TaskForm siblings={container.tasks} parentStart={parentStart} parentEnd={container.deadline} today={today} onCreate={add} onCancel={() => setAdding(false)} />}
      {(states.has('soon') || states.has('late')) && (
        <div className="key" aria-label="Өнгөний тайлбар">
          <b>Өнгө:</b>
          {states.has('soon') && <span style={{ '--k': 'var(--y)' } as React.CSSProperties}><i />шар = 1/3-аас бага хугацаа үлдсэн</span>}
          {states.has('late') && <span style={{ '--k': 'var(--bad)' } as React.CSSProperties}><i />улаан = хугацаа хэтэрсэн</span>}
        </div>
      )}
      {!tasks.length ? (
        <div className="empty"><b>Ажил алга</b>{emptyText}</div>
      ) : (
        <ol className="tasks">
          {tasks.map((t) => (
            <TaskCard key={t.id} goalId={goalId} container={container} task={t} today={today} color={color}
              flash={t.id === focusTaskId} parentOverdue={isGoalOverdue(container, today)} onTasksChange={onTasksChange} />
          ))}
        </ol>
      )}
    </>
  );
}
