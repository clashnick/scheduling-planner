import { CategoryIcon } from './CategoryIcon';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findPath, updateTask, type Goal } from '../../core/planner';
import { AlarmTestPage } from '../modules/alarms/AlarmTestPage';
import { signOut, useUser } from '../modules/account/auth';
import { AuthPage } from '../modules/account/AuthPage';
import { SyncBanner } from '../modules/account/SyncBanner';
import { FriendsPage } from '../modules/social/FriendsPage';
import { SharedGoalPage } from '../modules/social/SharedGoalPage';
import { CoachPage } from '../modules/ai/CoachPage';
import { setAutoPlan } from '../modules/ai/aiPlan';
import { applyChanges, type CoachChange, type GoalProposal } from '../../core/ai';
import { useSocial } from '../modules/social/useSocial';
import { CalendarPage } from '../modules/calendar/CalendarPage';
import { plannerCalendarData } from '../modules/planner/calendarProvider';
import { CategoryPage } from '../modules/planner/CategoryPage';
import type { NewGoal } from '../modules/planner/forms';
import { GoalPage } from '../modules/planner/GoalPage';
import { HomePage } from '../modules/planner/HomePage';
import { MapPage } from '../modules/planner/MapPage';
import { TaskPage } from '../modules/planner/TaskPage';
import { TreePage } from '../modules/planner/TreePage';
import { allNode, categoryNode, goalNode } from '../modules/planner/treeModel';
import { usePlanner } from '../modules/planner/usePlanner';
import { openPlannerSync } from '../sync/plannerStore';
import { Breadcrumbs, type Crumb } from './Breadcrumbs';
import { Drawer } from './Drawer';
import { goBack } from './nav';
import { useTheme } from './theme';
import { CardTreeIcon, ListIcon, TopBar, TreeIcon } from './TopBar';
import { href, useHashRoute, type View } from './useHashRoute';
import { useToday } from './useToday';

const Missing = ({ what }: { what: string }) => <div className="empty"><b>{what} олдсонгүй</b>Устгагдсан эсвэл холбоос буруу байна.</div>;

export function App() {
  const route = useHashRoute();
  const today = useToday();
  const { theme, toggle: toggleTheme } = useTheme();
  const { sync, goals, categories, status, update, updateGoal, updateCategories } = usePlanner(openPlannerSync);
  const user = useUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const all = goals ?? [];
  const social = useSocial(user?.id ?? null, all.map((g) => g.id), today);
  const calendar = useMemo(() => plannerCalendarData(all, today), [all, today]);
  useEffect(() => setMenuOpen(false), [route]);

  // Android back button: close the menu, else go back; on a main screen, leave the app.
  const isRoot = (route.name === 'home' && route.view === 'list') || route.name === 'calendar';
  const rootRef = useRef(isRoot);
  rootRef.current = isRoot;
  const menuRef = useRef(menuOpen);
  menuRef.current = menuOpen;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = NativeApp.addListener('backButton', () => {
      if (menuRef.current) setMenuOpen(false);
      else if (rootRef.current) NativeApp.exitApp();
      else goBack();
    });
    return () => { sub.then((s) => s.remove()); };
  }, []);

  const createGoal = (g: NewGoal) => {
    const id = crypto.randomUUID();
    update((gs) => [...gs, { id, ...g, tasks: [], extensions: [], notes: [] }]);
    window.location.hash = href.goal(id);
  };
  // from the coach chat: make the goal, keep what the chat learned as a note, and open it with the AI planner running
  const createFromCoach = (p: GoalProposal) => {
    const id = crypto.randomUUID();
    const notes = p.summary ? [{ id: crypto.randomUUID(), text: `AI туслахтай ярилцсанаас:\n${p.summary}`, at: new Date().toISOString() }] : [];
    update((gs) => [...gs, { id, name: p.name, categoryId: p.categoryId, start: p.start, deadline: p.deadline, budget: 0, color: gs.length % 6, tasks: [], extensions: [], notes }]);
    setAutoPlan(id, p.summary || p.name);
    window.location.hash = href.goal(id);
    return id;
  };
  // from the coach chat, after the user confirmed: finish / reopen / postpone / add tasks
  const applyCoachChanges = (changes: CoachChange[]) => {
    const r = applyChanges(all, changes, today, () => crypto.randomUUID());
    if (r.results.some((x) => x.ok)) update(() => r.goals);
    return r.results;
  };
  const toggleTask = (goalId: string, taskId: string) =>
    updateGoal(goalId, (g) => ({ ...g, tasks: updateTask(g.tasks, taskId, (t) => ({ ...t, done: !t.done, doneOn: t.done ? null : today })) }));
  const recolorGoal = (id: string, color: number) => updateGoal(id, (g) => ({ ...g, color }));
  const saveGoal = (g: Goal) => updateGoal(g.id, () => g);

  // dot in the top bar: uploading right now
  const saving = status?.online && status.pending > 0 && status.phase === 'syncing' ? 'saving' : 'ok';

  const doSignOut = async () => {
    if (!sync) return;
    setMenuOpen(false);
    if (sync.current.status.pending) await sync.syncNow();
    const left = sync.current.status.pending;
    if (left && !window.confirm(`${left} өөрчлөлт серверт хараахан очоогүй байна. Одоо гарвал тэдгээр нь устна. Гарах уу?`)) return;
    await sync.discard();
    await signOut();
    window.location.replace(href.home);
  };
  const goalId = route.name === 'goal' || route.name === 'task' ? route.goalId : null;
  const goal = goalId ? all.find((g) => g.id === goalId) : undefined;
  const category = route.name === 'category' ? categories.find((c) => c.id === route.categoryId)
    : goal ? categories.find((c) => c.id === goal.categoryId) : undefined;
  const taskPath = route.name === 'task' && goal ? findPath(goal.tasks, route.taskId) : null;
  const levelOf = (depth: number) => (depth === 0 ? 'Ажил' : 'Дэд ажил');
  // Төрөл › Зорилго › Ажил › Дэд ажил… (QA-02)
  const crumbs: Crumb[] = goal && (route.name === 'goal' || route.name === 'task') ? [
    ...(category ? [{ level: 'Төрөл', name: category.name, href: href.category(category.id) }] : []),
    { level: 'Зорилго', name: goal.name, href: href.goal(goal.id) },
    ...(taskPath ?? []).map((t, i) => ({ level: levelOf(i), name: t.name, href: href.taskScreen(goal.id, t.id) })),
  ] : [];

  // List / card tree / diagram — the same three buttons on every level.
  const switcher = (active: View | null, to: (v: View) => string) => (
    <div className="view-switch" role="group" aria-label="Харагдац">
      {([['list', 'Жагсаалт', <ListIcon key="l" />], ['tree', 'Карт мод', <CardTreeIcon key="t" />], ['map', 'Салаа диаграм', <TreeIcon key="m" />]] as const).map(([v, label, icon]) => (
        <a key={v} className={active === v ? 'icon-btn on' : 'icon-btn'} href={to(v)} aria-current={active === v ? 'page' : undefined} aria-label={label} title={label}>{icon}</a>
      ))}
    </div>
  );

  let bar: React.ReactNode;
  let body: React.ReactNode;
  if (goals === null) {
    bar = <TopBar title="Prismatic" />;
    body = <div className="empty"><b>Ачаалж байна…</b></div>;
  } else if (route.name === 'home') {
    bar = <TopBar title="Төлөвлөгөө" tab="goals" saving={saving} onMenu={() => setMenuOpen(true)} actions={switcher(route.view, href.homeView)} />;
    body = route.view === 'list'
      ? <HomePage categories={categories} goals={all} today={today}
          onCreateCategory={(c) => { const id = crypto.randomUUID(); updateCategories((cs) => [...cs, { id, ...c, notes: [] }]); window.location.hash = href.category(id); }}
          onCategoryNotes={(id, notes) => updateCategories((cs) => cs.map((x) => (x.id === id ? { ...x, notes } : x)))} />
      : route.view === 'tree' ? <TreePage root={allNode(categories, all, today)} today={today} onToggle={toggleTask} />
      : <MapPage root={allNode(categories, all, today)} today={today} />;
  } else if (route.name === 'category') {
    const c = category;
    bar = <TopBar back saving={saving} subtitle="Төрөл" color={c ? `var(--g${c.color % 6})` : undefined} title={c ? <><CategoryIcon name={c.icon} /><span className="ellipsis">{c.name}</span></> : 'Төрөл'}
      actions={c && switcher(route.view, (v) => href.categoryView(c.id, v))} />;
    body = !c ? <Missing what="Төрөл" />
      : route.view === 'tree' ? <TreePage root={categoryNode(c, all, today)} today={today} onToggle={toggleTask} />
      : route.view === 'map' ? <MapPage root={categoryNode(c, all, today)} today={today} />
      : <CategoryPage category={c} categories={categories} goals={all} today={today} onCreateGoal={createGoal} onColorChange={recolorGoal}
          onGoalNotes={(id, notes) => updateGoal(id, (g) => ({ ...g, notes }))}
          onSave={(d) => updateCategories((cs) => cs.map((x) => (x.id === c.id ? { ...x, ...d } : x)))}
          onDelete={() => { updateCategories((cs) => cs.filter((x) => x.id !== c.id)); window.location.replace(href.home); }} />;
  } else if (route.name === 'goal') {
    const tint = `var(--g${(goal?.color ?? 0) % 6})`;
    bar = <TopBar back saving={saving} color={tint} subtitle="Зорилго"
      title={<span className="ellipsis">{goal?.name ?? 'Зорилго'}</span>} actions={goal && switcher(route.view, (v) => href.goalView(goal.id, v))} />;
    body = !goal ? <Missing what="Зорилго" />
      : route.view === 'tree' ? <TreePage root={goalNode(goal, today)} today={today} onToggle={toggleTask} />
      : route.view === 'map' ? <MapPage root={goalNode(goal, today)} today={today} />
      : <GoalPage key={goal.id} goal={goal} categories={categories} today={today} focusTaskId={route.focusTaskId} onChange={saveGoal}
          sharing={{
            signedIn: !!user, friends: social.friends.friends, sharedWith: social.members.get(goal.id) ?? [],
            onToggle: (uid, on) => social.act((a) => (on ? a.share(goal.id, uid) : a.unshare(goal.id, uid))),
          }}
          onDelete={(id) => { update((gs) => gs.filter((g) => g.id !== id)); window.location.replace(category ? href.category(category.id) : href.home); }} />;
  } else if (route.name === 'task') {
    bar = <TopBar back saving={saving} color={`var(--g${(goal?.color ?? 0) % 6})`} actions={goal && switcher(null, (v) => href.goalView(goal.id, v))}
      subtitle={levelOf((taskPath?.length ?? 1) - 1)}
      title={taskPath?.at(-1)?.name ?? 'Ажил'} />;
    body = goal ? <TaskPage key={route.taskId} goal={goal} taskId={route.taskId} today={today} onChange={saveGoal} signedIn={!!user} /> : <Missing what="Зорилго" />;
  } else if (route.name === 'calendar') {
    bar = <TopBar title="Төлөвлөгөө" tab="calendar" saving={saving} onMenu={() => setMenuOpen(true)} />;
    body = <CalendarPage data={calendar} today={today}
      groups={all.map((g) => ({ id: g.id, name: g.name, color: `var(--g${g.color % 6})`, typeId: g.categoryId }))}
      types={categories.map((c) => ({ id: c.id, name: c.name, color: `var(--g${c.color % 6})`, icon: <CategoryIcon name={c.icon} size={15} /> }))} />;
  } else if (route.name === 'coach') {
    bar = <TopBar onMenu={() => setMenuOpen(true)} title="AI туслах" />;
    body = <CoachPage goals={all} categories={categories} today={today} signedIn={!!user} onCreateGoal={createFromCoach} onApplyChanges={applyCoachChanges} />;
  } else if (route.name === 'friends') {
    bar = <TopBar onMenu={() => setMenuOpen(true)} title="Найзууд" />;
    body = <FriendsPage social={social} tab={route.tab} today={today} signedIn={!!user} />;
  } else if (route.name === 'shared') {
    const sg = social.shared.find((x) => x.goal.id === route.goalId);
    bar = <TopBar back subtitle="Найзын зорилго" title={sg?.goal.name ?? 'Зорилго'} color={sg ? `var(--g${sg.goal.color % 6})` : undefined} />;
    body = <SharedGoalPage goalId={route.goalId} social={social} today={today} />;
  } else if (route.name === 'auth') {
    bar = <TopBar back title="Бүртгэл" />;
    body = user ? <div className="empty"><b>Нэвтэрсэн байна</b>{user.email}</div>
      : <AuthPage onDone={() => window.location.replace(href.home)} />;
  } else {
    bar = <TopBar back title="Сэрүүлэг тест" />;
    body = <AlarmTestPage />;
  }

  return (
    <>
      {bar}
      <SyncBanner status={status} onRetry={() => void sync?.syncNow()} />
      <main className="wrap">{crumbs.length > 0 && <Breadcrumbs items={crumbs} />}{body}</main>
      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} theme={theme} onToggleTheme={toggleTheme}
        current={route.name === 'home' ? 'home' : route.name === 'calendar' ? 'calendar' : route.name === 'coach' ? 'coach' : route.name === 'friends' ? 'friends' : 'other'}
        friendsBadge={social.badge}
        email={user === undefined ? undefined : user?.email ?? null} status={status}
        onSyncNow={() => void sync?.syncNow()} onSignOut={() => void doSignOut()} />
    </>
  );
}
