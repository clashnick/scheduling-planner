import { NoteIcon } from '../../app/icons';
import { CategoryIcon } from '../../app/CategoryIcon';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fmtDate } from './text';
import { NODE_H, NODE_W, layoutTree } from './treeLayout';
import type { TNode } from './treeModel';

const PAD = 12;

/** Branch diagram for any level: the root on top, everything below as boxes on curved lines. Scrolls sideways. */
export function MapPage({ root, today }: { root: TNode; today: string }) {
  const L = useMemo(() => layoutTree(root), [root]);
  const W = L.width + PAD * 2;
  const H = L.height + PAD * 2;
  const scroller = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const top = L.nodes.find((n) => n.depth === 0)!;

  // Open zoomed to fit the screen width (never below 50%), then centre on the root.
  const fit = () => {
    const box = scroller.current;
    if (box) setZoom(Math.max(0.5, Math.min(1, +(box.clientWidth / W).toFixed(2))));
  };
  useLayoutEffect(fit, [W]);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box) box.scrollLeft = (PAD + top.x + NODE_W / 2) * zoom - box.clientWidth / 2;
  }, [zoom, top.x]);

  return (
    <div style={{ '--c': root.color } as React.CSSProperties}>
      <div className="map-tools">
        <span className="subtle">{root.count ? `${root.count.done}/${root.count.total} дууссан` : ''}</span>
        <div className="row">
          <button className="btn small" aria-label="Жижигрүүлэх" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}>−</button>
          <span className="mono subtle">{Math.round(zoom * 100)}%</span>
          <button className="btn small" aria-label="Томруулах" onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))}>+</button>
          <button className="btn small text" onClick={fit}>Багтаах</button>
        </div>
      </div>
      <div className="map-scroll" ref={scroller}>
        <svg width={W * zoom} height={H * zoom} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${root.label}: мод`}>
          <g transform={`translate(${PAD} ${PAD})`}>
            {L.edges.map(([p, c], i) => {
              const x1 = p.x + NODE_W / 2, y1 = p.y + NODE_H, x2 = c.x + NODE_W / 2, y2 = c.y, my = (y1 + y2) / 2;
              return <path key={i} className="map-edge" style={{ '--c': c.item.color } as React.CSSProperties} d={`M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`} />;
            })}
            {L.nodes.map((n) => {
              const t = n.item;
              const solid = t.level !== 'task';
              const cls = solid ? 'map-root' : `map-node${t.state ? ` st-${t.state}` : ''}`;
              return (
                <a key={`${t.level}-${t.id}`} href={t.href} style={{ '--c': t.color } as React.CSSProperties}>
                  <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx={solid ? 12 : 10} className={cls} />
                  <foreignObject x={n.x} y={n.y} width={NODE_W} height={NODE_H}>
                    <div className={`map-card${solid ? ' root' : ''}${t.state ? ` st-${t.state}` : ''}`}>
                      {t.notes ? <span className="map-note" title={`${t.notes} тэмдэглэл`}><NoteIcon size={11} />{t.notes}</span> : null}
                      <b>{t.icon && <CategoryIcon name={t.icon} size={13} />}{t.done && t.level === 'task' ? '✓ ' : ''}{t.label}</b>
                      {t.start && t.end ? <span className="mono">{fmtDate(t.start, today)}–{fmtDate(t.end, today)}</span>
                        : t.count ? <span className="mono">{t.count.done}/{t.count.total}</span> : null}
                      {t.level === 'goal' && <span className="map-range" />}
                    </div>
                  </foreignObject>
                </a>
              );
            })}
            {L.edges.map(([p, c], i) => (
              <g key={`j${i}`} style={{ '--c': c.item.color } as React.CSSProperties}>
                <circle className="map-joint" cx={p.x + NODE_W / 2} cy={p.y + NODE_H} r="5" />
                <circle className="map-joint" cx={c.x + NODE_W / 2} cy={c.y} r="5" />
              </g>
            ))}
          </g>
        </svg>
      </div>
      <p className="subtle" style={{ textAlign: 'center' }}>Том мод бол хажуу тийш гүйлгэнэ. Хайрцаг дээр дарвал тэр нь нээгдэнэ.</p>
    </div>
  );
}
