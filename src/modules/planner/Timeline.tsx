import { rangeFraction } from '../../../core/planner';
import { fmtDate } from './text';

/** Goal timeline: a green→orange bar from start to deadline, with a marker for today. */
export function Timeline({ start, end, today, compact }: { start: string; end: string; today: string; compact?: boolean }) {
  const pos = Math.round(rangeFraction(start, end, today) * 100);
  const showNow = today >= start && today <= end;
  return (
    <div className={compact ? 'tl compact' : 'tl'}>
      <div className="tl-bar">{showNow && <span className="tl-now" style={{ left: `${pos}%` }} title="Өнөөдөр" />}</div>
      <div className="tl-labels mono">
        <span>{fmtDate(start, today)}</span>
        {showNow && !compact && <span className="muted">Өнөөдөр</span>}
        <span>{fmtDate(end, today)}</span>
      </div>
    </div>
  );
}
