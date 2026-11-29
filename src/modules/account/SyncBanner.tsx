import { CloudOffIcon } from '../../app/icons';
import type { SyncStatus } from '../../sync/plannerSync';

const changes = (n: number) => `${n} өөрчлөлт`;

/** One line describing sync, for the menu. */
export function syncLine(s: SyncStatus): string {
  if (!s.online) return s.pending ? `Офлайн · ${changes(s.pending)} хүлээгдэж байна` : 'Офлайн · өөрчлөлт энэ төхөөрөмжид хадгалагдана';
  if (s.phase === 'syncing') return 'Синк хийж байна…';
  if (s.phase === 'error') return `Синк амжилтгүй · ${changes(s.pending)} хүлээгдэж байна, дахин оролдоно`;
  if (s.pending) return `${changes(s.pending)} илгээгдэхийг хүлээж байна`;
  if (s.lastSyncedAt) {
    const t = new Date(s.lastSyncedAt);
    return `Синк хийгдсэн · ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  }
  return 'Синк хийгдсэн';
}

/** Shown under the top bar while offline or when the server refused something. Hidden when all is well. */
export function SyncBanner({ status, onRetry }: { status: SyncStatus | null; onRetry: () => void }) {
  if (!status?.signedIn) return null;
  if (!status.online) {
    return (
      <div className="sync-banner offline" role="status">
        <CloudOffIcon />
        <span><b>Офлайн горим.</b> {status.pending
          ? `${changes(status.pending)} энэ төхөөрөмжид хадгалагдсан, холбогдмогц автоматаар илгээнэ.`
          : 'Өөрчлөлт энэ төхөөрөмжид хадгалагдаж, холбогдмогц илгээгдэнэ.'}</span>
      </div>
    );
  }
  if (status.phase === 'error' && status.pending) {
    return (
      <div className="sync-banner error" role="status">
        <span>Синк хийж чадсангүй · {changes(status.pending)} хүлээгдэж байна.</span>
        <button className="btn small" onClick={onRetry}>Дахин</button>
      </div>
    );
  }
  if (status.rejected) {
    return <div className="sync-banner error" role="status"><span>{changes(status.rejected)}-ийг сервер хүлээж аваагүй. Энэ төхөөрөмж дээр л үлдсэн.</span></div>;
  }
  return null;
}
