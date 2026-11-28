import { useEffect, useState } from 'react';
import { markInAppNavigation } from './nav';

export type Route =
  | { name: 'goals' }
  | { name: 'goal'; goalId: string; focusTaskId: string | null }
  | { name: 'calendar' }
  | { name: 'alarm-test' };

function parse(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h === 'calendar') return { name: 'calendar' };
  if (h === 'alarm-test') return { name: 'alarm-test' };
  const m = /^goal\/([^/]+)(?:\/task\/(.+))?$/.exec(h);
  if (m) return { name: 'goal', goalId: decodeURIComponent(m[1]!), focusTaskId: m[2] ? decodeURIComponent(m[2]) : null };
  return { name: 'goals' };
}

export const href = {
  goals: '#goals',
  calendar: '#calendar',
  alarmTest: '#alarm-test',
  goal: (id: string) => `#goal/${encodeURIComponent(id)}`,
  task: (goalId: string, taskId: string) => `#goal/${encodeURIComponent(goalId)}/task/${encodeURIComponent(taskId)}`,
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
