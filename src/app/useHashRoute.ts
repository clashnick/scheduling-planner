import { useEffect, useState } from 'react';
import { markInAppNavigation } from './nav';

export type Route =
  | { name: 'goals' }
  | { name: 'goal'; goalId: string; focusTaskId: string | null }
  | { name: 'task'; goalId: string; taskId: string }
  | { name: 'tree'; goalId: string }
  | { name: 'map'; goalId: string }
  | { name: 'calendar' }
  | { name: 'alarm-test' };

function parse(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h === 'calendar') return { name: 'calendar' };
  if (h === 'alarm-test') return { name: 'alarm-test' };
  const t = /^goal\/([^/]+)\/t\/(.+)$/.exec(h);
  if (t) return { name: 'task', goalId: decodeURIComponent(t[1]!), taskId: decodeURIComponent(t[2]!) };
  const tr = /^goal\/([^/]+)\/(tree|map)$/.exec(h);
  if (tr) return { name: tr[2] === 'map' ? 'map' : 'tree', goalId: decodeURIComponent(tr[1]!) };
  const m = /^goal\/([^/]+)(?:\/task\/(.+))?$/.exec(h);
  if (m) return { name: 'goal', goalId: decodeURIComponent(m[1]!), focusTaskId: m[2] ? decodeURIComponent(m[2]) : null };
  return { name: 'goals' };
}

export const href = {
  goals: '#goals',
  calendar: '#calendar',
  alarmTest: '#alarm-test',
  goal: (id: string) => `#goal/${encodeURIComponent(id)}`,
  /** Goal screen, scrolled to a task (used by the calendar). */
  task: (goalId: string, taskId: string) => `#goal/${encodeURIComponent(goalId)}/task/${encodeURIComponent(taskId)}`,
  /** A task's own screen with its subtasks. */
  taskScreen: (goalId: string, taskId: string) => `#goal/${encodeURIComponent(goalId)}/t/${encodeURIComponent(taskId)}`,
  /** Card tree view. */
  tree: (goalId: string) => `#goal/${encodeURIComponent(goalId)}/tree`,
  /** Branch diagram view. */
  map: (goalId: string) => `#goal/${encodeURIComponent(goalId)}/map`,
};

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      markInAppNavigation();
      setRoute(parse(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
