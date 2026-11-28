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
};

const BackIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const BellIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16zM10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
);

export function TopBar({ title, back, tab, saving = 'ok', color }: Props) {
  return (
    <header className={color ? 'appbar tinted' : 'appbar'} style={color ? ({ '--c': color } as React.CSSProperties) : undefined}>
      <div className="appbar-row">
        {back && <button className="icon-btn" aria-label="Буцах" onClick={goBack}><BackIcon /></button>}
        <div className="appbar-title">{title}</div>
        {saving !== 'ok' && <span className="save-dot" data-state={saving} title={saving === 'error' ? 'Хадгалж чадсангүй' : 'Хадгалж байна…'} />}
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
