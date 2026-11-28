import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countTasks, taskState, type Goal } from '../../../core/planner';
import { href } from '../../app/useHashRoute';
import { goalColor } from './parts';
import { fmtDate } from './text';
import { NODE_H, NODE_W, layoutTree } from './treeLayout';

const PAD = 12;

/** Branch diagram: the goal on top, tasks hanging below as boxes with curved lines. Scrolls sideways. */
export function MapPage({ goal, today }: { goal: Goal; today: string }) {
  const L = useMemo(() => layoutTree(goal.tasks), [goal.tasks]);
  const W = L.width + PAD * 2;
  const H = L.height + PAD * 2;
  const scroller = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const root = L.nodes.find((n) => !n.task)!;

  // Open zoomed to fit the screen width (never below 50%), then centre on the goal.
  const fit = () => {
    const box = scroller.current;
    if (!box) return;
    setZoom(Math.max(0.5, Math.min(1, +(box.clientWidth / W).toFixed(2))));
  };
  useLayoutEffect(fit, [W]);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box) box.scrollLeft = (PAD + root.x + NODE_W / 2) * zoom - box.clientWidth / 2;
  }, [zoom, root.x]);
  const all = countTasks(goal.tasks);

  return (
    <div style={goalColor(goal)}>
      <div className="map-tools">
        <span className="subtle">{all.total} ажил · {all.done} дууссан</span>
        <div className="row">
          <button className="btn small" aria-label="Жижигрүүлэх" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}>−</button>
          <span className="mono subtle">{Math.round(zoom * 100)}%</span>
          <button className="btn small" aria-label="Томруулах" onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))}>+</button>
          <button className="btn small text" onClick={fit}>Багтаах</button>
        </div>
      </div>
      <div className="map-scroll" ref={scroller}>
        <svg width={W * zoom} height={H * zoom} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${goal.name}: ажлын мод`}>
          <defs>
            <linearGradient id="map-range"><stop offset="0" stopColor="var(--rs)" /><stop offset="1" stopColor="var(--re)" /></linearGradient>
          </defs>
          <g transform={`translate(${PAD} ${PAD})`}>
            {L.edges.map(([p, c], i) => {
              const x1 = p.x + NODE_W / 2, y1 = p.y + NODE_H, x2 = c.x + NODE_W / 2, y2 = c.y;
              const my = (y1 + y2) / 2;
              return <path key={i} className="map-edge" d={`M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`} />;
            })}
            {L.nodes.map((n) => {
              if (!n.task) {
                return (
                  <a key="root" href={href.goal(goal.id)}>
                    <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx="12" className="map-root" />
                    <foreignObject x={n.x} y={n.y} width={NODE_W} height={NODE_H}>
                      <div className="map-card root"><b>{goal.name}</b><span className="map-range" /></div>
                    </foreignObject>
                  </a>
                );
              }
              const t = n.task;
              const st = taskState(t, today);
              const c = countTasks(t.tasks);
              return (
                <a key={t.id} href={href.taskScreen(goal.id, t.id)}>
                  <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx="10" className={`map-node st-${st}`} />
                  <foreignObject x={n.x} y={n.y} width={NODE_W} height={NODE_H}>
                    <div className={`map-card st-${st}`}>
                      <b>{t.done ? '✓ ' : ''}{t.name}</b>
                      <span className="mono">{fmtDate(t.start, today)}–{fmtDate(t.end, today)}</span>
                      {c.total > 0 && <span className="cnode-bar"><b style={{ width: `${Math.round((c.done / c.total) * 100)}%` }} /></span>}
                    </div>
                  </foreignObject>
                </a>
              );
            })}
            {/* joints go last so they sit on top of the box edges */}
            {L.edges.map(([p, c], i) => (
              <g key={`j${i}`}>
                <circle className="map-joint" cx={p.x + NODE_W / 2} cy={p.y + NODE_H} r="5" />
                <circle className="map-joint" cx={c.x + NODE_W / 2} cy={c.y} r="5" />
              </g>
            ))}
          </g>
        </svg>
      </div>
      <p className="subtle" style={{ textAlign: 'center' }}>Том мод бол хажуу тийш гүйлгэнэ. Хайрцаг дээр дарвал тэр ажил нээгдэнэ.</p>
    </div>
  );
}
