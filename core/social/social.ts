import { addDays, diffDays, taskState, type Goal, type Task } from '../planner';

export type Profile = { id: string; username: string; display_name: string };
export type FriendshipRow = {
  requester_id: string; addressee_id: string; status: 'pending' | 'accepted';
  created_at: string; accepted_at: string | null;
  requester: Profile | null; addressee: Profile | null;
};
export type Friend = { profile: Profile; since: string };
export type Friendships = { friends: Friend[]; incoming: Friend[]; outgoing: Friend[] };

export const USERNAME = /^[a-z0-9_]{3,24}$/;
/** The name to show: display name, else @username. */
export const nameOf = (p: Pick<Profile, 'username' | 'display_name'> | null | undefined) =>
  p ? (p.display_name.trim() || `@${p.username}`) : 'Нэргүй';
/** Two letters for an avatar circle. */
export function initials(p: Pick<Profile, 'username' | 'display_name'>): string {
  const n = p.display_name.trim() || p.username;
  const parts = n.split(/\s+/).filter(Boolean);
  return ((parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : n.slice(0, 2)) || '?').toUpperCase();
}

/** Split my friendship rows into friends, requests to me, and requests from me. */
export function classifyFriendships(rows: FriendshipRow[], me: string): Friendships {
  const out: Friendships = { friends: [], incoming: [], outgoing: [] };
  for (const r of rows) {
    const mine = r.requester_id === me;
    const other = mine ? r.addressee : r.requester;
    if (!other) continue;
    if (r.status === 'accepted') out.friends.push({ profile: other, since: r.accepted_at ?? r.created_at });
    else (mine ? out.outgoing : out.incoming).push({ profile: other, since: r.created_at });
  }
  const byName = (a: Friend, b: Friend) => nameOf(a.profile).localeCompare(nameOf(b.profile));
  out.friends.sort(byName);
  out.incoming.sort((a, b) => b.since.localeCompare(a.since));
  out.outgoing.sort((a, b) => b.since.localeCompare(a.since));
  return out;
}

/** What a search result button should say for this person. */
export type Relation = 'self' | 'friend' | 'sent' | 'received' | 'none';
export function relationTo(id: string, me: string, f: Friendships): Relation {
  if (id === me) return 'self';
  if (f.friends.some((x) => x.profile.id === id)) return 'friend';
  if (f.outgoing.some((x) => x.profile.id === id)) return 'sent';
  if (f.incoming.some((x) => x.profile.id === id)) return 'received';
  return 'none';
}

// ---------------------------------------------------------------- feed

export type FeedEvent = { id: number | string; actor_id: string; goal_id: string | null; task_id: string | null; kind: string; data: Record<string, unknown>; at: string };
/** A friend's goal shared with me, with who owns it. */
export type SharedGoal = { goal: Goal; owner: Profile };

export type FeedItem = {
  key: string;
  /** When it happened (event time, or the day after a missed deadline). */
  at: string;
  who: string;
  goalId: string | null;
  goalName: string;
  text: string;
  tone: 'good' | 'warn' | 'bad' | 'info';
};

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function findTask(tasks: Task[], id: string): Task | undefined {
  for (const t of tasks) {
    if (t.id === id) return t;
    const sub = findTask(t.tasks, id);
    if (sub) return sub;
  }
  return undefined;
}

/** One event in plain Mongolian. */
export function describeEvent(e: FeedEvent, taskName: string | null): { text: string; tone: FeedItem['tone'] } {
  const t = taskName ? `«${taskName}»` : 'нэг';
  const reason = str(e.data.reason).trim();
  const why = reason ? ` · «${reason}»` : '';
  switch (e.kind) {
    case 'task.completed': return { text: `${t} ажлыг дуусгалаа`, tone: 'good' };
    case 'task.reopened': return { text: `${t} ажлыг дахин нээлээ`, tone: 'info' };
    case 'task.postponed': return { text: `${t} ажлыг ${n(e.data.days)} хоног хойшлууллаа${why}`, tone: 'warn' };
    case 'goal.extended': return { text: `Зорилгынхоо хугацааг ${n(e.data.days)} хоногоор сунгалаа${why}`, tone: 'warn' };
    case 'goal.created': return { text: 'Шинэ зорилго тавилаа', tone: 'info' };
    default: return { text: e.kind, tone: 'info' };
  }
}

/**
 * The partner feed: what friends did on goals they share with me (newest first),
 * plus a line for every task or goal of theirs that is past its deadline right now.
 */
export function buildFeed(events: FeedEvent[], shared: SharedGoal[], today: string, me: string): FeedItem[] {
  const goals = new Map(shared.map((s) => [s.goal.id, s]));
  const items: FeedItem[] = [];
  for (const e of events) {
    if (e.actor_id === me || !e.goal_id) continue;
    const s = goals.get(e.goal_id);
    if (!s) continue;
    const task = e.task_id ? findTask(s.goal.tasks, e.task_id) : undefined;
    const d = describeEvent(e, task?.name ?? null);
    items.push({ key: `e${e.id}`, at: e.at, who: nameOf(s.owner), goalId: s.goal.id, goalName: s.goal.name, ...d });
  }
  // a deadline is missed at the start of the next day
  const dayAfter = (iso: string) => `${addDays(iso, 1)}T00:00:00.000Z`;
  for (const s of shared) {
    const walk = (list: Task[]) => list.forEach((t) => {
      if (taskState(t, today) === 'late') {
        items.push({
          key: `late:${t.id}:${t.end}`, at: dayAfter(t.end), who: nameOf(s.owner), goalId: s.goal.id, goalName: s.goal.name,
          text: `«${t.name}» ажлын хугацаа ${diffDays(today, t.end)} хоног хэтэрсэн`, tone: 'bad',
        });
      }
      walk(t.tasks);
    });
    walk(s.goal.tasks);
    const allDone = s.goal.tasks.length > 0 && s.goal.tasks.every((t) => t.done);
    if (s.goal.deadline < today && !allDone) {
      items.push({
        key: `late-goal:${s.goal.id}:${s.goal.deadline}`, at: dayAfter(s.goal.deadline), who: nameOf(s.owner), goalId: s.goal.id,
        goalName: s.goal.name, text: `Зорилгын хугацаа ${diffDays(today, s.goal.deadline)} хоног хэтэрсэн`, tone: 'bad',
      });
    }
  }
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

/** How many feed items are newer than the last time the feed was opened. */
export const unseen = (items: FeedItem[], seenAt: string | null) => (seenAt ? items.filter((i) => i.at > seenAt).length : items.length);
