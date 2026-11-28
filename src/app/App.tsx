import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useMemo, useRef } from 'react';
import { findPath } from '../../core/planner';
import { createLocalPlannerRepository } from '../adapters/localPlannerRepository';
import { AlarmTestPage } from '../modules/alarms/AlarmTestPage';
import { CalendarPage } from '../modules/calendar/CalendarPage';
import { plannerCalendarData } from '../modules/planner/calendarProvider';
import type { NewGoal } from '../modules/planner/forms';
import { GoalPage } from '../modules/planner/GoalPage';
import { GoalsPage } from '../modules/planner/GoalsPage';
import { TaskPage } from '../modules/planner/TaskPage';
import { TreePage } from '../modules/planner/TreePage';
import { MapPage } from '../modules/planner/MapPage';
import { usePlanner } from '../modules/planner/usePlanner';
import { goBack } from './nav';
import { useTheme } from './theme';
import { CardTreeIcon, ListIcon, TopBar, TreeIcon } from './TopBar';
import { href, useHashRoute } from './useHashRoute';
import { useToday } from './useToday';

const repo = createLocalPlannerRepository();

export function App() {
  const route = useHashRoute();
  const today = useToday();
  const { theme, toggle: toggleTheme } = useTheme();
  const { goals, saveState, update, updateGoal } = usePlanner(repo);
  const calendar = useMemo(() => plannerCalendarData(goals ?? [], today), [goals, today]);

  // Android back button: go back inside the app; on a main tab, leave the app.
  const isRoot = route.name === 'goals' || route.name === 'calendar';
  const isRootRef = useRef(isRoot);
  isRootRef.current = isRoot;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = NativeApp.addListener('backButton', () => {
      if (isRootRef.current) NativeApp.exitApp();
      else goBack();
    });
    return () => { sub.then((s) => s.remove()); };
  }, []);

  const createGoal = (g: NewGoal) => {
    const id = crypto.randomUUID();
    update((gs) => [...gs, { id, ...g, tasks: [], extensions: [] }]);
    window.location.hash = href.goal(id);
  };

  const saving = saveState === 'error' ? 'error' : saveState === 'saving' ? 'saving' : 'ok';
  const goal = route.name === 'goal' || route.name === 'task' || route.name === 'tree' || route.name === 'map' ? goals?.find((g) => g.id === route.goalId) : undefined;
  const taskPath = route.name === 'task' && goal ? findPath(goal.tasks, route.taskId) : null;
  const goalTint = `var(--g${(goal?.color ?? 0) % 6})`;
  // Three view buttons in the goal's top bar: list (default), card tree, branch diagram.
  const viewButtons = (active: 'list' | 'tree' | 'map' | null) => goal && (
    <div className="view-switch" role="group" aria-label="Харагдац">
      <a className={active === 'list' ? 'icon-btn on' : 'icon-btn'} href={href.goal(goal.id)} aria-current={active === 'list' ? 'page' : undefined}
        aria-label="Жагсаалт" title="Жагсаалт"><ListIcon /></a>
      <a className={active === 'tree' ? 'icon-btn on' : 'icon-btn'} href={href.tree(goal.id)} aria-current={active === 'tree' ? 'page' : undefined}
        aria-label="Карт мод" title="Карт мод"><CardTreeIcon /></a>
      <a className={active === 'map' ? 'icon-btn on' : 'icon-btn'} href={href.map(goal.id)} aria-current={active === 'map' ? 'page' : undefined}
        aria-label="Салаа диаграм" title="Салаа диаграм"><TreeIcon /></a>
    </div>
  );

  return (
    <>
      {route.name === 'goal' ? (
        <TopBar back saving={saving} color={goalTint} title={<span className="ellipsis">{goal?.name ?? 'Зорилго'}</span>} actions={viewButtons('list')} />
      ) : route.name === 'task' ? (
        <TopBar back saving={saving} color={goalTint} actions={viewButtons(null)}
          subtitle={[goal?.name, ...(taskPath ?? []).slice(0, -1).map((t) => t.name)].filter(Boolean).join(' › ')}
          title={taskPath?.at(-1)?.name ?? 'Ажил'} />
      ) : route.name === 'tree' || route.name === 'map' ? (
        <TopBar back saving={saving} color={goalTint} title={<span className="ellipsis">{goal?.name ?? 'Зорилго'}</span>} actions={viewButtons(route.name)} />
      ) : route.name === 'alarm-test' ? (
        <TopBar back title="Сэрүүлэг тест" />
      ) : (
        <TopBar title="Зорилгын төлөвлөгөө" tab={route.name === 'calendar' ? 'calendar' : 'goals'} saving={saving} theme={theme} onToggleTheme={toggleTheme} />
      )}
      <main className="wrap">
        {goals === null ? (
          <div className="empty"><b>Ачаалж байна…</b></div>
        ) : route.name === 'alarm-test' ? (
          <AlarmTestPage />
        ) : route.name === 'calendar' ? (
          <CalendarPage data={calendar} today={today} groups={goals.map((g) => ({ id: g.id, name: g.name, color: `var(--g${g.color % 6})` }))} />
        ) : route.name === 'task' ? (
          goal ? <TaskPage key={route.taskId} goal={goal} taskId={route.taskId} today={today} onChange={(g) => updateGoal(g.id, () => g)} />
            : <div className="empty"><b>Зорилго олдсонгүй</b></div>
        ) : route.name === 'tree' ? (
          goal ? <TreePage goal={goal} today={today} onChange={(g) => updateGoal(g.id, () => g)} /> : <div className="empty"><b>Зорилго олдсонгүй</b></div>
        ) : route.name === 'map' ? (
          goal ? <MapPage goal={goal} today={today} /> : <div className="empty"><b>Зорилго олдсонгүй</b></div>
        ) : route.name === 'goal' ? (
          <GoalPage key={route.goalId} goal={goal} today={today} focusTaskId={route.focusTaskId}
            onChange={(g) => updateGoal(g.id, () => g)}
            onDelete={(id) => { update((gs) => gs.filter((g) => g.id !== id)); window.location.replace(href.goals); }} />
        ) : (
          <GoalsPage goals={goals} today={today} onCreate={createGoal} onColorChange={(id, color) => updateGoal(id, (g) => ({ ...g, color }))} />
        )}
      </main>
    </>
  );
}
