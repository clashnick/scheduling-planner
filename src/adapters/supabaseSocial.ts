import type { SupabaseClient } from '@supabase/supabase-js';
import { withNotes } from '../../core/planner';
import type { FeedEvent, FriendshipRow, Profile, SharedGoal } from '../../core/social';
import { assemble, pickRow } from '../../core/sync';

export type MyProfile = Profile & { discoverable: boolean };
/** goal id → user ids it is shared with (my goals only). */
export type Members = Map<string, string[]>;

/** Plain-Mongolian message for a Supabase error. */
function fail(error: { message: string; code?: string } | null, context = ''): never | void {
  if (!error) return;
  const m = error.message.toLowerCase();
  if (error.code === '23505' && context === 'username') throw new Error('Энэ нэрийг өөр хүн авсан байна.');
  if (error.code === '23505') throw new Error('Хүсэлт аль хэдийн байна.');
  if (error.code === '23514' && context === 'username') throw new Error('Нэр 3–24 тэмдэгт: зөвхөн жижиг латин үсэг, тоо, _ байна.');
  if (error.code === '42501' || m.includes('row-level security')) throw new Error('Үүнийг хийх эрх алга.');
  if (!error.code || m.includes('fetch')) throw new Error('Интернэт холболтоо шалгана уу.');
  throw new Error(error.message);
}

const PROFILE = 'id, username, display_name';

/** Adapter: friends, sharing and the partner feed (online only, not part of the offline sync). */
export function createSocial(db: SupabaseClient, me: string) {
  return {
    me,

    async profile(): Promise<MyProfile> {
      const { data, error } = await db.from('profiles').select(`${PROFILE}, discoverable`).eq('id', me).single();
      fail(error);
      return data as MyProfile;
    },

    async updateProfile(p: Partial<Pick<MyProfile, 'username' | 'display_name' | 'discoverable'>>) {
      const { error } = await db.from('profiles').update(p).eq('id', me);
      fail(error, 'username' in p ? 'username' : '');
    },

    async search(q: string): Promise<Profile[]> {
      if (q.trim().length < 3) return [];
      const { data, error } = await db.rpc('search_profiles', { q });
      fail(error);
      return (data ?? []) as Profile[];
    },

    async friendships(): Promise<FriendshipRow[]> {
      const { data, error } = await db.from('friendships').select(
        `requester_id, addressee_id, status, created_at, accepted_at,
         requester:profiles!friendships_requester_id_fkey(${PROFILE}),
         addressee:profiles!friendships_addressee_id_fkey(${PROFILE})`,
      );
      fail(error);
      return (data ?? []) as unknown as FriendshipRow[];
    },

    async request(other: string) {
      fail((await db.from('friendships').insert({ requester_id: me, addressee_id: other })).error);
    },
    async accept(requester: string) {
      fail((await db.from('friendships').update({ status: 'accepted', accepted_at: new Date().toISOString() })
        .eq('requester_id', requester).eq('addressee_id', me)).error);
    },
    /** Decline, cancel or unfriend: removes the row (and any goal sharing between us). */
    async remove(other: string) {
      fail((await db.from('friendships').delete()
        .or(`and(requester_id.eq.${me},addressee_id.eq.${other}),and(requester_id.eq.${other},addressee_id.eq.${me})`)).error);
    },

    /** Who each of my goals is shared with. */
    async members(myGoalIds: string[]): Promise<Members> {
      const out: Members = new Map();
      if (!myGoalIds.length) return out;
      const { data, error } = await db.from('goal_members').select('goal_id, user_id').in('goal_id', myGoalIds);
      fail(error);
      for (const r of (data ?? []) as { goal_id: string; user_id: string }[]) out.set(r.goal_id, [...(out.get(r.goal_id) ?? []), r.user_id]);
      return out;
    },
    async share(goalId: string, user: string) {
      fail((await db.from('goal_members').insert({ goal_id: goalId, user_id: user, role: 'viewer' })).error);
    },
    async unshare(goalId: string, user: string) {
      fail((await db.from('goal_members').delete().eq('goal_id', goalId).eq('user_id', user)).error);
    },

    /** Friends' goals shared with me, with their tasks, as normal Goal trees (read-only). */
    async sharedWithMe(): Promise<SharedGoal[]> {
      const g = await db.from('goals').select(`*, owner:profiles!goals_owner_id_fkey(${PROFILE})`).neq('owner_id', me).is('deleted_at', null);
      fail(g.error);
      const rows = (g.data ?? []) as (Record<string, unknown> & { owner: Profile })[];
      if (!rows.length) return [];
      const t = await db.from('tasks').select('*').in('goal_id', rows.map((r) => r.id as string)).is('deleted_at', null);
      fail(t.error);
      const tree = assemble({
        categories: [],
        goals: rows.map((r) => pickRow('goals', r)),
        tasks: ((t.data ?? []) as Record<string, unknown>[]).map((r) => pickRow('tasks', r)),
      });
      const goals = withNotes(tree).goals;
      return goals.map((goal, i) => ({ goal, owner: rows[i]!.owner }));
    },

    /** What friends did on goals shared with me (newest 100). */
    async events(goalIds: string[]): Promise<FeedEvent[]> {
      if (!goalIds.length) return [];
      const { data, error } = await db.from('events').select('id, actor_id, goal_id, task_id, kind, data, at')
        .in('goal_id', goalIds).neq('actor_id', me).order('at', { ascending: false }).limit(100);
      fail(error);
      return (data ?? []) as FeedEvent[];
    },
  };
}

export type Social = ReturnType<typeof createSocial>;
