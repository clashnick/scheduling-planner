import { useState } from 'react';
import { isGoalOverdue, sortTasks, type Container, type Task } from '../../../core/planner';
import { TaskForm, type NewTask } from './forms';
import { TaskCard } from './TaskCard';

/** "Ажлууд" section: the same list, add form and legend for a goal's tasks or a task's subtasks. */
export function TaskList({ goalId, container, parentStart, color, today, focusTaskId, title, emptyText, onTasksChange }: {
  goalId: string; container: Container; parentStart: string; color: string; today: string;
  focusTaskId: string | null; title: string; emptyText: string; onTasksChange: (tasks: Task[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const tasks = sortTasks(container.tasks);
  const add = (t: NewTask) => {
    setAdding(false);
    onTasksChange([...container.tasks, { ...t, id: crypto.randomUUID(), done: false, doneOn: null, createdOn: today, history: [], tasks: [] }]);
  };
  return (
    <>
      <div className="head-row">
        <h2>{title}</h2>
        <button className="btn primary" onClick={() => setAdding((v) => !v)}>+ Ажил нэмэх</button>
      </div>
      {adding && <TaskForm siblings={container.tasks} parentStart={parentStart} parentEnd={container.deadline} today={today} onCreate={add} onCancel={() => setAdding(false)} />}
      {tasks.length > 0 && (
        <div className="key">
          <span style={{ '--k': 'var(--y)' } as React.CSSProperties}><i />1/3-аас бага хугацаа үлдсэн</span>
          <span style={{ '--k': 'var(--bad)' } as React.CSSProperties}><i />Хугацаа хэтэрсэн</span>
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
