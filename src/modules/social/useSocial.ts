import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildFeed, classifyFriendships, unseen, type FeedEvent, type FeedItem, type Friendships, type SharedGoal,
} from '../../../core/social';
import { supabase } from '../../adapters/supabase';
import { createSocial, type Members, type MyProfile, type Social } from '../../adapters/supabaseSocial';

const SEEN = 'social.feedSeen';
const NOTIFIED = 'social.notifiedAt';
const EMPTY: Friendships = { friends: [], incoming: [], outgoing: [] };

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export type SocialState = {
  api: Social | null;
  profile: MyProfile | null;
  friends: Friendships;
  members: Members;
  shared: SharedGoal[];
  feed: FeedItem[];
  loading: boolean;
  error: string;
  /** New requests + unseen feed items: the menu badge. */
  badge: number;
  unseenFeed: number;
  refresh: () => Promise<void>;
  /** Run an action, show its error if it fails, then reload. Resolves true on success. */
  act: (fn: (api: Social) => Promise<unknown>) => Promise<boolean>;
  markFeedSeen: () => void;
};

/** Phone notification for feed items that arrived since the last check (native app only). */
async function notify(items: FeedItem[]) {
  if (!Capacitor.isNativePlatform()) return;
  const last = read(NOTIFIED);
  const now = new Date().toISOString();
  write(NOTIFIED, now);
  if (!last) return;                       // first run: don't flood with old history
  const fresh = items.filter((i) => i.at > last && i.at <= now).slice(0, 3);
  if (!fresh.length) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await LocalNotifications.schedule({
      notifications: fresh.map((i, k) => ({
        id: Math.floor(Date.now() / 1000) % 1_000_000 + k,
        title: `${i.who} · ${i.goalName}`,
        body: i.text,
        extra: { href: `#shared/${i.goalId}` },
      })),
    });
  } catch { /* notifications are a bonus */ }
}

/** Friends, sharing and the partner feed for the signed-in user. Online only. */
export function useSocial(userId: string | null | undefined, myGoalIds: string[], today: string): SocialState {
  const api = useMemo(() => (supabase && userId ? createSocial(supabase, userId) : null), [userId]);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [friends, setFriends] = useState<Friendships>(EMPTY);
  const [members, setMembers] = useState<Members>(new Map());
  const [shared, setShared] = useState<SharedGoal[]>([]);
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [seenAt, setSeenAt] = useState<string | null>(read(SEEN));
  const goalKey = myGoalIds.join(',');
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (!api || busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const [p, rows, m, sh] = await Promise.all([
        api.profile(), api.friendships(), api.members(goalKey ? goalKey.split(',') : []), api.sharedWithMe(),
      ]);
      const ev = await api.events(sh.map((s) => s.goal.id));
      setProfile(p); setFriends(classifyFriendships(rows, api.me)); setMembers(m); setShared(sh); setEvents(ev);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [api, goalKey]);

  useEffect(() => {
    if (!api) { setProfile(null); setFriends(EMPTY); setMembers(new Map()); setShared([]); setEvents([]); return; }
    void refresh();
    const onShow = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onShow);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 60_000);
    return () => { document.removeEventListener('visibilitychange', onShow); clearInterval(timer); };
  }, [api, refresh]);

  // tapping a partner notification opens that friend's goal
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
      const target = (e.notification.extra as { href?: string } | undefined)?.href;
      if (target?.startsWith('#shared/')) window.location.hash = target;
    });
    return () => { void sub.then((h) => h.remove()); };
  }, []);

  const feed = useMemo(() => (api ? buildFeed(events, shared, today, api.me) : []), [api, events, shared, today]);
  useEffect(() => { if (feed.length) void notify(feed); }, [feed]);

  const act = useCallback(async (fn: (a: Social) => Promise<unknown>) => {
    if (!api) return false;
    try { await fn(api); setError(''); await refresh(); return true; }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); return false; }
  }, [api, refresh]);

  const unseenFeed = unseen(feed, seenAt);
  const markFeedSeen = useCallback(() => { const now = new Date().toISOString(); write(SEEN, now); setSeenAt(now); }, []);

  return {
    api, profile, friends, members, shared, feed, loading, error,
    badge: friends.incoming.length + unseenFeed, unseenFeed, refresh, act, markFeedSeen,
  };
}
