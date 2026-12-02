import { initials } from '../../../core/social';

/** Initials in a coloured circle; the colour is stable per person. */
export function Avatar({ name, username, size = 40 }: { name: string; username: string; size?: number }) {
  let h = 0;
  for (const ch of username) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span className="avatar-i" style={{ '--a': `var(--g${h % 6})`, width: size, height: size, fontSize: size * 0.38 } as React.CSSProperties} aria-hidden>
      {initials({ username, display_name: name })}
    </span>
  );
}
