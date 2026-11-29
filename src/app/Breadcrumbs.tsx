import { useEffect, useRef } from 'react';

export type Crumb = { level: string; name: string; href?: string | undefined };

/**
 * Where am I: Төрөл › Зорилго › Ажил › Дэд ажил, each with its level name.
 * Parents are links; the last item is the current screen. On a narrow phone the row
 * scrolls sideways and starts scrolled to the end, so the current level is always visible.
 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { const el = ref.current; if (el) el.scrollLeft = el.scrollWidth; }, [items]);
  if (items.length < 2) return null;
  return (
    <nav className="crumbs" aria-label="Байршил">
      <ol ref={ref}>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          const body = <><small>{c.level}</small><span>{c.name}</span></>;
          return (
            <li key={i}>
              {last || !c.href ? <span className="crumb here" aria-current="page">{body}</span> : <a className="crumb" href={c.href}>{body}</a>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
