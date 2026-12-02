import { NotesChip } from './Notes';
import { CategoryIcon } from '../../app/CategoryIcon';
import { useState } from 'react';
import { Timeline } from './Timeline';
import { fmtDate } from './text';
import type { TNode } from './treeModel';

const pill = {
  done: ['ok', 'дууссан'], late: ['late', 'хоцорсон'], soon: ['soon', 'дөхсөн'], live: ['live', 'хийгдэж байна'], wait: ['', 'хүлээгдэж буй'],
} as const;

/** Card tree for any level (Бүгд, a type, or a goal): the root as a header, everything below as cards on curved branches. */
export function TreePage({ root, today, onToggle }: { root: TNode; today: string; onToggle: (goalId: string, taskId: string) => void }) {
  return (
    <div className="ctree" style={{ '--c': root.color } as React.CSSProperties}>
      <a className="ctree-root" href={root.href}>
        <b className="with-icon">{root.icon && <CategoryIcon name={root.icon} size={20} />}{root.label}</b>
        {root.start && root.end && <Timeline start={root.start} end={root.end} today={today} done={root.done} compact />}
        {root.count && <span className="ctree-sum">{root.count.done} / {root.count.total} дууссан</span>}
      </a>
      {root.children.length
        ? <Branch nodes={root.children} today={today} onToggle={onToggle} />
        : <div className="empty" style={{ marginTop: 12 }}><b>Хоосон байна</b>Жагсаалт харагдацаас нэмнэ үү.</div>}
    </div>
  );
}

function Branch({ nodes, today, onToggle }: { nodes: TNode[]; today: string; onToggle: (goalId: string, taskId: string) => void }) {
  return <ul className="cbranch">{nodes.map((n) => <Node key={n.id} node={n} today={today} onToggle={onToggle} />)}</ul>;
}

function Node({ node: n, today, onToggle }: { node: TNode; today: string; onToggle: (goalId: string, taskId: string) => void }) {
  const [open, setOpen] = useState(true);
  const kids = n.children.length > 0;
  const chip = n.state ? pill[n.state] : null;
  return (
    <li style={{ '--c': n.color } as React.CSSProperties}>
      <div className={`cnode lvl-${n.level}${n.state ? ` st-${n.state}` : ''}${n.done ? ' st-done' : ''}${n.notes ? ' has-notes' : ''}`}>
        <div className="cnode-row">
          {n.level === 'task' && n.goalId && (
            <button className={n.done ? 'ck on' : 'ck'} aria-label={n.done ? 'Дуусаагүй болгох' : 'Дууссан'} onClick={() => onToggle(n.goalId!, n.id)}>{n.done ? '✓' : ''}</button>
          )}
          {n.icon && <span className="cat-icon small"><CategoryIcon name={n.icon} size={18} /></span>}
          <a className="cnode-name" href={n.href}>{n.label}</a>
          {chip && <span className={`chip ${chip[0]}`}>{chip[1]}</span>}
          {n.level === 'goal' && <span className="chip lvl">зорилго</span>}
          {kids && <button className="icon-btn cnode-tgl" aria-expanded={open} aria-label={open ? 'Хураах' : 'Дэлгэх'} onClick={() => setOpen(!open)}>{open ? '▾' : '▸'}</button>}
        </div>
        {(n.start || n.count) && (
          <div className="cnode-row sub">
            {n.start && n.end && <span className="mono">{fmtDate(n.start, today)}–{fmtDate(n.end, today)}</span>}
            <NotesChip count={n.notes ?? 0} short />
            {n.count && n.count.total > 0 && <>
              <span className="cnode-bar"><b style={{ width: `${Math.round((n.count.done / n.count.total) * 100)}%` }} /></span>
              <span className="mono">{n.count.done}/{n.count.total}</span>
            </>}
          </div>
        )}
      </div>
      {kids && open && <Branch nodes={n.children} today={today} onToggle={onToggle} />}
    </li>
  );
}
