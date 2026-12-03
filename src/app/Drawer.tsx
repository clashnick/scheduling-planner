import { useEffect } from 'react';
import { syncLine } from '../modules/account/SyncBanner';
import type { SyncStatus } from '../sync/plannerSync';
import { BellIcon, CalendarIcon, LoginIcon, LogoutIcon, MoonIcon, SparkIcon, SunIcon, SyncIcon, TargetIcon, UserIcon, UsersIcon } from './icons';
import type { Theme } from './theme';
import { href } from './useHashRoute';

type Props = {
  open: boolean; onClose: () => void; theme: Theme; onToggleTheme: () => void; current: 'home' | 'calendar' | 'coach' | 'friends' | 'other';
  /** New friend requests + unseen partner news. */
  friendsBadge: number;
  /** Signed-in email; null = guest; undefined = still checking. */
  email: string | null | undefined;
  status: SyncStatus | null;
  onSyncNow: () => void;
  onSignOut: () => void;
};

/** Side menu opened from ☰: account, views and settings. Types live on the main screen. */
export function Drawer({ open, onClose, theme, onToggleTheme, current, friendsBadge, email, status, onSyncNow, onSignOut }: Props) {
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
          <div className="drawer-account-text">
            {email
              ? <><b className="ellipsis">{email}</b><span>{status ? syncLine(status) : 'Ачаалж байна…'}</span>
                  {status?.lastError && <span className="drawer-error">Алдаа: {status.lastError}</span>}</>
              : <><b>Нэвтрээгүй</b><span>Өгөгдөл зөвхөн энэ төхөөрөмж дээр хадгалагдаж байна.</span></>}
          </div>
        </div>
        {email === null && (
          <a className="drawer-item" href={href.auth} onClick={onClose}><LoginIcon /><span>Нэвтрэх / Бүртгүүлэх</span></a>
        )}
        {email && <>
          <button className="drawer-item" onClick={onSyncNow} disabled={status?.phase === 'syncing'}><SyncIcon /><span>Одоо синк хийх</span></button>
          <button className="drawer-item" onClick={onSignOut}><LogoutIcon /><span>Гарах</span></button>
        </>}

        <h4>Харагдац</h4>
        <a className={current === 'home' ? 'drawer-item on' : 'drawer-item'} href={href.home} onClick={onClose}><TargetIcon /><span>Нүүр</span></a>
        <a className={current === 'calendar' ? 'drawer-item on' : 'drawer-item'} href={href.calendar} onClick={onClose}><CalendarIcon /><span>Календарь</span></a>
        <a className={current === 'coach' ? 'drawer-item on' : 'drawer-item'} href={href.coach} onClick={onClose}><SparkIcon /><span>AI туслах</span></a>
        <a className={current === 'friends' ? 'drawer-item on' : 'drawer-item'} href={href.friends()} onClick={onClose}>
          <UsersIcon /><span>Найзууд</span>{friendsBadge > 0 && <span className="drawer-badge" aria-label={`${friendsBadge} шинэ`}>{friendsBadge}</span>}
        </a>

        <h4>Тохиргоо</h4>
        <button className="drawer-item" onClick={onToggleTheme} role="switch" aria-checked={theme === 'dark'}>
          {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
          <span>Бараан горим</span><span className={theme === 'dark' ? 'switch on' : 'switch'} />
        </button>
        <a className="drawer-item" href={href.alarmTest} onClick={onClose}><BellIcon /><span>Сэрүүлэг тест</span></a>

        <p className="drawer-foot">Prismatic · v0.3</p>
      </nav>
    </div>
  );
}
