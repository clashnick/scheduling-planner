import { useEffect, useState } from 'react';
import type { ISODate } from '../../core/planner';

function localToday(): ISODate {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Today's local date, refreshed every minute and when the tab regains focus (fixes the stale-after-midnight bug). */
export function useToday(): ISODate {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const tick = () => setToday(localToday());
    const id = window.setInterval(tick, 60_000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', tick);
    };
  }, []);
  return today;
}
