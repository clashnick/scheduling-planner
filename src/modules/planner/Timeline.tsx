import { timelineView } from '../../../core/planner';
import { days, fmtDate } from './text';

const pct = (f: number) => `${(f * 100).toFixed(2)}%`;

/**
 * Day-progress bar: start → end in green → orange.
 * - the part already gone is solid, what's left is faded
 * - a yellow strip under the last third marks the "running out" zone; the dot turns yellow inside it
 * - past the end the bar grows with a red striped overdue part; the dot turns red at the tip
 */
export function Timeline({ start, end, today, done = false, compact }: { start: string; end: string; today: string; done?: boolean; compact?: boolean }) {
  const v = timelineView(start, end, today, done);
  const gone = v.phase === 'late' || v.phase === 'done' ? v.endAt : v.dotAt * v.endAt;

  const centre = v.phase === 'done' ? '✓ дууссан'
    : v.phase === 'before' ? `${v.startsIn} хоногийн дараа эхэлнэ`
    : v.phase === 'late' ? `+${days(v.overdue)} хэтэрсэн`
    : compact ? `${v.elapsed} / ${v.total} хоног` : `${v.elapsed} / ${v.total} хоног өнгөрсөн · ${days(v.left)} үлдсэн`;

  return (
    <div className={`tl2 ph-${v.phase}${compact ? ' compact' : ''}`}>
      <div className="tl2-track">
        <div className="tl2-range" style={{ width: pct(v.endAt) }} />
        <div className="tl2-future" style={{ left: pct(gone), width: pct(Math.max(0, v.endAt - gone)) }} />
        <div className="tl2-zone" style={{ left: pct(v.soonFrom), width: pct(v.endAt - v.soonFrom) }} title="1/3-аас бага хугацаа үлдсэн бүс" />
        {v.phase === 'late' && <>
          <div className="tl2-over" style={{ left: pct(v.endAt), right: 0 }} />
          <div className="tl2-end" style={{ left: pct(v.endAt) }} />
        </>}
        {v.phase !== 'before' && <span className="tl2-dot" style={{ left: pct(v.phase === 'done' ? v.endAt : v.dotAt * v.endAt) }}>{v.phase === 'done' ? '✓' : ''}</span>}
      </div>
      <div className="tl2-labels">
        <span className="mono">{fmtDate(start, today)}</span>
        <span className={`tl2-centre ${v.phase}`}>{centre}</span>
        <span className="mono">{fmtDate(end, today)}</span>
      </div>
    </div>
  );
}
