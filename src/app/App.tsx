import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useMemo, useRef } from 'react';
import { createLocalPlannerRepository } from '../adapters/localPlannerRepository';
import { AlarmTestPage } from '../modules/alarms/AlarmTestPage';
import { CalendarPage } from '../modules/calendar/CalendarPage';
import { plannerCalendarData } from '../modules/planner/calendarProvider';
import type { NewGoal } from '../modules/planner/forms';
import { GoalPage } from '../modules/planner/GoalPage';
import { GoalsPage } from '../modules/planner/GoalsPage';
import { usePlanner } from '../modules/planner/usePlanner';
import { goBack } from './nav';
import { useTheme } from './theme';
import { TopBar } from './TopBar';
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
  const goal = route.name === 'goal' ? goals?.find((g) => g.id === route.goalId) : undefined;

  return (
    <>
      {route.name === 'goal' ? (
        <TopBar back saving={saving} color={`var(--g${(goal?.color ?? 0) % 6})`} title={<span className="ellipsis">{goal?.name ?? 'Зорилго'}</span>} />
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
