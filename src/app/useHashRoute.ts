import { useEffect, useState } from 'react';
import { markInAppNavigation } from './nav';

/** How a level is shown: plain list, card tree, or branch diagram. */
export type View = 'list' | 'tree' | 'map';

export type Route =
  | { name: 'home'; view: View }
  | { name: 'category'; categoryId: string; view: View }
  | { name: 'goal'; goalId: string; view: View; focusTaskId: string | null }
  | { name: 'task'; goalId: string; taskId: string }
  | { name: 'calendar' }
  | { name: 'coach' }
  | { name: 'alarm-test' }
  | { name: 'auth' }
  | { name: 'friends'; tab: FriendsTab }
  | { name: 'shared'; goalId: string };

/** Tabs of the friends screen. */
export type FriendsTab = 'people' | 'shared' | 'feed';

const viewOf = (s: string | undefined): View => (s === 'tree' ? 'tree' : s === 'map' ? 'map' : 'list');
const dec = decodeURIComponent;

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h === 'calendar') return { name: 'calendar' };
  if (h === 'coach') return { name: 'coach' };
  if (h === 'alarm-test') return { name: 'alarm-test' };
  if (h === 'auth') return { name: 'auth' };
  let f = /^friends(?:\/(shared|feed))?$/.exec(h);
  if (f) return { name: 'friends', tab: (f[1] as FriendsTab | undefined) ?? 'people' };
  f = /^shared\/(.+)$/.exec(h);
  if (f) return { name: 'shared', goalId: dec(f[1]!) };
  let m = /^goal\/([^/]+)\/t\/(.+)$/.exec(h);
  if (m) return { name: 'task', goalId: dec(m[1]!), taskId: dec(m[2]!) };
  m = /^goal\/([^/]+)\/task\/(.+)$/.exec(h);
  if (m) return { name: 'goal', goalId: dec(m[1]!), view: 'list', focusTaskId: dec(m[2]!) };
  m = /^goal\/([^/]+)(?:\/(tree|map))?$/.exec(h);
  if (m) return { name: 'goal', goalId: dec(m[1]!), view: viewOf(m[2]), focusTaskId: null };
  m = /^type\/([^/]+)(?:\/(tree|map))?$/.exec(h);
  if (m) return { name: 'category', categoryId: dec(m[1]!), view: viewOf(m[2]) };
  m = /^home\/(tree|map)$/.exec(h);
  if (m) return { name: 'home', view: viewOf(m[1]) };
  return { name: 'home', view: 'list' };
}

const enc = encodeURIComponent;
const withView = (base: string, v: View) => (v === 'list' ? base : `${base}/${v}`);

export const href = {
  home: '#home',
  homeView: (v: View) => withView('#home', v),
  calendar: '#calendar',
  /** AI coach chat. */
  coach: '#coach',
  alarmTest: '#alarm-test',
  auth: '#auth',
  friends: (tab: FriendsTab = 'people') => (tab === 'people' ? '#friends' : `#friends/${tab}`),
  /** A friend's goal shared with me (read-only). */
  shared: (goalId: string) => `#shared/${enc(goalId)}`,
  category: (id: string) => `#type/${enc(id)}`,
  categoryView: (id: string, v: View) => withView(`#type/${enc(id)}`, v),
  goal: (id: string) => `#goal/${enc(id)}`,
  goalView: (id: string, v: View) => withView(`#goal/${enc(id)}`, v),
  /** Goal screen, scrolled to a task (used by the calendar). */
  task: (goalId: string, taskId: string) => `#goal/${enc(goalId)}/task/${enc(taskId)}`,
  /** A task's own screen with its subtasks. */
  taskScreen: (goalId: string, taskId: string) => `#goal/${enc(goalId)}/t/${enc(taskId)}`,
};

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      markInAppNavigation();
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
