import { useState } from 'react';
import { nameOf, type Friend } from '../../../core/social';
import { href } from '../../app/useHashRoute';
import { Avatar } from './Avatar';

/**
 * Choose which friends can watch this goal (accountability partners).
 * They see its progress, tasks, deadlines and notes, read-only, and get told about postpones and overdue tasks.
 */
export function SharePanel({ friends, sharedWith, signedIn, onToggle, onClose }: {
  friends: Friend[]; sharedWith: string[]; signedIn: boolean;
  onToggle: (userId: string, on: boolean) => Promise<boolean>; onClose: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!signedIn) {
    return <div className="banner">Найзтай хуваалцахын тулд эхлээд <a href={href.auth}>нэвтэрнэ үү</a>.</div>;
  }
  return (
    <section className="share" aria-label="Найзтай хуваалцах">
      <header className="share-head">
        <b>Хэн харж байх вэ?</b>
        <button className="icon-btn" aria-label="Хаах" onClick={onClose}>×</button>
      </header>
      <p className="subtle">Сонгосон найз тань энэ зорилгын явц, ажлууд, тэмдэглэлийг харна. Та хойшлуулах эсвэл хугацаа хэтрэхэд мэдэгдэл авна. Өөрчлөх эрхгүй.</p>
      {friends.length === 0 ? (
        <div className="share-empty">Одоогоор найз алга. <a href={href.friends()}>Найз нэмэх</a></div>
      ) : (
        <ul className="share-list">
          {friends.map(({ profile: p }) => {
            const on = sharedWith.includes(p.id);
            return (
              <li key={p.id}>
                <Avatar name={p.display_name} username={p.username} size={34} />
                <span className="share-name"><b>{nameOf(p)}</b><small>@{p.username}</small></span>
                <button role="switch" aria-checked={on} disabled={busy === p.id} aria-label={`${nameOf(p)}-д харуулах`}
                  className={on ? 'switch on' : 'switch'}
                  onClick={async () => { setBusy(p.id); await onToggle(p.id, !on); setBusy(null); }} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
