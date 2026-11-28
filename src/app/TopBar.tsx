import type { ReactNode } from 'react';
import { MenuIcon } from './icons';
import { goBack } from './nav';
import { href } from './useHashRoute';

type Props = {
  title: ReactNode;
  /** Show a back arrow (sub-screens). */
  back?: boolean | undefined;
  /** Show the main tabs under the title (root screens). */
  tab?: 'goals' | 'calendar' | undefined;
  saving?: 'saving' | 'error' | 'ok' | undefined;
  /** Paint the bar in this colour (a goal's or type's identity colour). */
  color?: string | undefined;
  /** Small line above the title, e.g. the type or goal a screen belongs to. */
  subtitle?: string | undefined;
  /** Extra buttons on the right (the view switch). */
  actions?: ReactNode;
  /** Show ☰ on the left (main screens) and call this when tapped. */
  onMenu?: (() => void) | undefined;
};

const BackIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);


export function TopBar({ title, back, tab, saving = 'ok', color, subtitle, actions, onMenu }: Props) {
  return (
    <header className={color ? 'appbar tinted' : 'appbar'} style={color ? ({ '--c': color } as React.CSSProperties) : undefined}>
      <div className="appbar-row">
        {back && <button className="icon-btn" aria-label="Буцах" onClick={goBack}><BackIcon /></button>}
        {onMenu && <button className="icon-btn" aria-label="Цэс нээх" onClick={onMenu}><MenuIcon /></button>}
        <div className="appbar-title">
          {subtitle ? <div className="two-line"><small className="ellipsis">{subtitle}</small><span className="ellipsis">{title}</span></div> : title}
        </div>
        {saving !== 'ok' && <span className="save-dot" data-state={saving} title={saving === 'error' ? 'Хадгалж чадсангүй' : 'Хадгалж байна…'} />}
        {actions}

      </div>
      {tab && (
        <nav className="appbar-tabs" aria-label="Харагдац">
          <a href={href.home} aria-current={tab === 'goals' ? 'page' : undefined}>Нүүр</a>
          <a href={href.calendar} aria-current={tab === 'calendar' ? 'page' : undefined}>Календарь</a>
        </nav>
      )}
    </header>
  );
}

export const TreeIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="3" width="6" height="5" rx="1.5" /><rect x="3" y="16" width="6" height="5" rx="1.5" /><rect x="15" y="16" width="6" height="5" rx="1.5" />
    <path d="M12 8v4M6 16v-4h12v4" />
  </svg>
);

export const CardTreeIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="9" height="5" rx="1.5" /><rect x="10" y="10" width="11" height="4.5" rx="1.5" /><rect x="10" y="16.5" width="11" height="4.5" rx="1.5" />
    <path d="M6 8v4.5a2 2 0 0 0 2 2h2M6 12v4.8a2 2 0 0 0 2 2h2" />
  </svg>
);

export const ListIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="5" rx="1.5" /><rect x="3" y="11" width="18" height="5" rx="1.5" /><path d="M3 19.5h18" />
  </svg>
);
