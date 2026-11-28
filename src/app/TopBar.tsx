import type { ReactNode } from 'react';
import { goBack } from './nav';
import { href } from './useHashRoute';

type Props = {
  title: ReactNode;
  /** Show a back arrow (sub-screens). */
  back?: boolean;
  /** Show the main tabs under the title (root screens). */
  tab?: 'goals' | 'calendar';
  saving?: 'saving' | 'error' | 'ok';
  /** Paint the bar in this colour (a goal's identity colour). */
  color?: string;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  /** Small line above the title, e.g. the goal a task belongs to. */
  subtitle?: string;
  /** Extra buttons on the right (e.g. the tree button). */
  actions?: ReactNode;
};

const BackIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const BellIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
);

const SunIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </svg>
);
const MoonIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
);

export function TopBar({ title, back, tab, saving = 'ok', color, theme, onToggleTheme, subtitle, actions }: Props) {
  return (
    <header className={color ? 'appbar tinted' : 'appbar'} style={color ? ({ '--c': color } as React.CSSProperties) : undefined}>
      <div className="appbar-row">
        {back && <button className="icon-btn" aria-label="Буцах" onClick={goBack}><BackIcon /></button>}
        <div className="appbar-title">
          {subtitle ? <div className="two-line"><small className="ellipsis">{subtitle}</small><span className="ellipsis">{title}</span></div> : title}
        </div>
        {saving !== 'ok' && <span className="save-dot" data-state={saving} title={saving === 'error' ? 'Хадгалж чадсангүй' : 'Хадгалж байна…'} />}
        {actions}
        {onToggleTheme && (
          <button className="icon-btn" onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Цайвар горим' : 'Бараан горим'} title={theme === 'dark' ? 'Цайвар горим' : 'Бараан горим'}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        )}
        {!back && <a className="icon-btn" href={href.alarmTest} aria-label="Сэрүүлэг тест"><BellIcon /></a>}
      </div>
      {tab && (
        <nav className="appbar-tabs" aria-label="Харагдац">
          <a href={href.goals} aria-current={tab === 'goals' ? 'page' : undefined}>Зорилгууд</a>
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
