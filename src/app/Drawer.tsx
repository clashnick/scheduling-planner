import { useEffect } from 'react';
import { BellIcon, CalendarIcon, TargetIcon, UserIcon } from './icons';
import type { Theme } from './theme';
import { href } from './useHashRoute';

type Props = { open: boolean; onClose: () => void; theme: Theme; onToggleTheme: () => void; current: 'home' | 'calendar' | 'other' };

/** Side menu opened from ☰: its own window for account, views and settings. Types live on the main screen. */
export function Drawer({ open, onClose, theme, onToggleTheme, current }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div className={open ? 'drawer open' : 'drawer'} aria-hidden={!open}>
      <div className="drawer-scrim" onClick={onClose} />
      <nav className="drawer-panel" aria-label="Цэс">
        <div className="drawer-account">
          <span className="avatar"><UserIcon /></span>
          <div>
            <b>Нэвтрээгүй</b>
            <span>Өгөгдөл зөвхөн энэ төхөөрөмж дээр хадгалагдаж байна. Бүртгэл удахгүй нэмэгдэнэ.</span>
          </div>
        </div>

        <h4>Харагдац</h4>
        <a className={current === 'home' ? 'drawer-item on' : 'drawer-item'} href={href.home} onClick={onClose}><TargetIcon /><span>Нүүр</span></a>
        <a className={current === 'calendar' ? 'drawer-item on' : 'drawer-item'} href={href.calendar} onClick={onClose}><CalendarIcon /><span>Календарь</span></a>

        <h4>Тохиргоо</h4>
        <button className="drawer-item" onClick={onToggleTheme} role="switch" aria-checked={theme === 'dark'}>
          <span className="drawer-emoji" aria-hidden="true">{theme === 'dark' ? '☾' : '☀'}</span>
          <span>Бараан горим</span><span className={theme === 'dark' ? 'switch on' : 'switch'} />
        </button>
        <a className="drawer-item" href={href.alarmTest} onClick={onClose}><BellIcon /><span>Сэрүүлэг тест</span></a>

        <p className="drawer-foot">Зорилгын төлөвлөгөө · v0.1</p>
      </nav>
    </div>
  );
}
