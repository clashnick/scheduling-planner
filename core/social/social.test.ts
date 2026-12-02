import { goal, task } from '../planner/fixtures';
import { buildFeed, classifyFriendships, describeEvent, initials, nameOf, relationTo, unseen, USERNAME, type FeedEvent, type FriendshipRow } from './social';

const me = 'me';
const bat = { id: 'b', username: 'bat', display_name: 'Бат' };
const dorj = { id: 'd', username: 'dorj', display_name: '' };
const saraa = { id: 's', username: 'saraa', display_name: 'Сараа Б' };
const meP = { id: me, username: 'manduul', display_name: 'Мандуул' };
const row = (r: Partial<FriendshipRow>): FriendshipRow => ({
  requester_id: me, addressee_id: 'x', status: 'pending', created_at: '2026-12-01T00:00:00Z', accepted_at: null, requester: meP, addressee: null, ...r,
});

describe('friends', () => {
  const f = classifyFriendships([
    row({ addressee_id: 'b', addressee: bat, status: 'accepted', accepted_at: '2026-12-02T00:00:00Z' }),
    row({ requester_id: 'd', requester: dorj, addressee_id: me, addressee: meP }),
    row({ addressee_id: 's', addressee: saraa }),
  ], me);
  it('splits into friends, incoming and outgoing', () => {
    expect(f.friends.map((x) => x.profile.id)).toEqual(['b']);
    expect(f.incoming.map((x) => x.profile.id)).toEqual(['d']);
    expect(f.outgoing.map((x) => x.profile.id)).toEqual(['s']);
  });
  it('knows the relation for search results', () => {
    expect(['b', 'd', 's', 'z', me].map((id) => relationTo(id, me, f))).toEqual(['friend', 'received', 'sent', 'none', 'self']);
  });
  it('names and initials', () => {
    expect(nameOf(dorj)).toBe('@dorj');
    expect(nameOf(bat)).toBe('Бат');
    expect(initials(saraa)).toBe('СБ');
    expect(initials(dorj)).toBe('DO');
  });
  it('username rule matches the database', () => {
    expect(['bat', 'dorj_99', 'a1_'].every((u) => USERNAME.test(u))).toBe(true);
    expect(['ba', 'Bat', 'бат', 'with space', 'x'.repeat(25)].some((u) => USERNAME.test(u))).toBe(false);
  });
});

describe('feed', () => {
  const today = '2026-12-10';
  const g = goal({
    id: 'g1', name: 'IELTS', deadline: '2027-01-10', tasks: [
      task({ id: 't1', name: 'Сонсгол', start: '2026-12-01', end: '2026-12-08' }),                // 2 days late
      task({ id: 't2', name: 'Бичих', start: '2026-12-01', end: '2026-12-20', tasks: [task({ id: 't2a', name: 'Essay 1', start: '2026-12-01', end: '2026-12-09' })] }),
    ],
  });
  const ev = (e: Partial<FeedEvent>): FeedEvent => ({ id: 1, actor_id: 'b', goal_id: 'g1', task_id: 't1', kind: 'task.postponed', data: {}, at: '2026-12-09T10:00:00Z', ...e });

  it('describes events in Mongolian, with the reason', () => {
    expect(describeEvent(ev({ data: { days: 3, reason: 'өвчтэй' } }), 'Сонсгол')).toEqual({ text: '«Сонсгол» ажлыг 3 хоног хойшлууллаа · «өвчтэй»', tone: 'warn' });
    expect(describeEvent(ev({ kind: 'task.completed' }), 'Сонсгол').tone).toBe('good');
    expect(describeEvent(ev({ kind: 'goal.extended', data: { days: 7 } }), null).text).toBe('Зорилгынхоо хугацааг 7 хоногоор сунгалаа');
  });
  it('merges events and overdue tasks (subtasks too), newest first; skips my own events', () => {
    const feed = buildFeed([
      ev({ id: 1, data: { days: 2 } }),
      ev({ id: 2, actor_id: me, kind: 'task.completed' }),
      ev({ id: 3, kind: 'task.completed', task_id: 't2a', at: '2026-12-10T08:00:00Z' }),
    ], [{ goal: g, owner: bat }], today, me);
    expect(feed.map((i) => i.text)).toEqual([
      '«Essay 1» ажлыг дуусгалаа',
      '«Essay 1» ажлын хугацаа 1 хоног хэтэрсэн',
      '«Сонсгол» ажлыг 2 хоног хойшлууллаа',
      '«Сонсгол» ажлын хугацаа 2 хоног хэтэрсэн',
    ]);
    expect(feed.every((i) => i.who === 'Бат' && i.goalName === 'IELTS')).toBe(true);
  });
  it('flags a goal past its deadline', () => {
    const late = { ...g, deadline: '2026-12-05', tasks: [] };
    expect(buildFeed([], [{ goal: late, owner: bat }], today, me).map((i) => i.text)).toEqual(['Зорилгын хугацаа 5 хоног хэтэрсэн']);
  });
  it('ignores events on goals no longer shared', () => {
    expect(buildFeed([ev({ goal_id: 'gone' })], [], today, me)).toEqual([]);
  });
  it('counts unseen items', () => {
    const feed = buildFeed([ev({})], [{ goal: g, owner: bat }], today, me);
    expect(unseen(feed, null)).toBe(feed.length);
    // after 12/09 00:00: the postpone (12/09 10:00) and «Essay 1» going overdue (12/10 00:00)
    expect(unseen(feed, '2026-12-09T00:00:00Z')).toBe(2);
  });
});
