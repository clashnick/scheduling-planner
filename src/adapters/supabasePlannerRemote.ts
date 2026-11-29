import type { SupabaseClient } from '@supabase/supabase-js';
import { pickRow, type Change, type EventRow, type TableName } from '../../core/sync';
import { RemoteError, type PlannerRemote } from '../sync/plannerSync';

const TABLES: TableName[] = ['categories', 'goals', 'tasks'];
const PAGE = 1000;
/** Pull a little earlier than the cursor: rows committed at the same moment are not missed. Merging twice is harmless. */
const OVERLAP_MS = 30_000;

type PgError = { message: string; code?: string; details?: string | null; hint?: string | null } | null;

/**
 * What kind of failure a PostgREST error is.
 * No code: the request never got an answer (offline). 22xxx / 23xxx: the data breaks a rule,
 * so sending it again cannot help. Anything else (42501 permission denied, PGRST301 expired
 * login, 5xx) can pass once fixed, so it is retried, never dropped.
 */
export function classify(code: string | undefined): 'network' | 'server' | 'rejected' {
  if (!code) return 'network';
  if (/^2[23]/.test(code)) return 'rejected';
  return 'server';
}

function check(error: PgError, where: string) {
  if (!error) return;
  const text = [`${where}: ${error.code ? `[${error.code}] ` : ''}${error.message}`, error.details, error.hint].filter(Boolean).join(' · ');
  throw new RemoteError(classify(error.code), text);
}

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null);

/** Adapter: the planner tables in Supabase (see supabase/migrations/0002_planner.sql). */
export function createSupabasePlannerRemote(db: SupabaseClient): PlannerRemote {
  return {
    async push(changes: Change[], events: EventRow[]) {
      for (const table of TABLES) {
        const rows = changes.filter((c) => c.table === table).map((c) => c.row);
        if (rows.length) check((await db.from(table).upsert(rows, { onConflict: 'id' })).error, `push ${table}`);
      }
      if (events.length) {
        check((await db.from('events').upsert(events, { onConflict: 'client_id', ignoreDuplicates: true })).error, 'push events');
      }
    },

    async pull(userId: string, since: string | null) {
      const from = since ? new Date(Date.parse(since) - OVERLAP_MS).toISOString() : null;
      const rows: Change[] = [];
      let cursor = since;
      for (const table of TABLES) {
        for (let offset = 0; ; offset += PAGE) {
          let q = db.from(table).select('*').order('updated_at').order('id').range(offset, offset + PAGE - 1);
          if (table !== 'tasks') q = q.eq('owner_id', userId);   // tasks: RLS + merge keep only this account's goals
          if (from) q = q.gt('updated_at', from);
          const { data, error } = await q;
          check(error, `pull ${table}`);
          for (const r of (data ?? []) as Record<string, unknown>[]) {
            const meta = { changed_at: iso(r.changed_at)!, deleted_at: iso(r.deleted_at) };
            rows.push({ table, row: { ...pickRow(table as 'tasks', r), ...meta } } as Change);
            const u = iso(r.updated_at);
            if (u && (!cursor || u > cursor)) cursor = u;
          }
          if (!data || data.length < PAGE) break;
        }
      }
      return { rows, cursor };
    },

    subscribe(userId: string, onChange: () => void) {
      const channel = db.channel(`planner-${userId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: `owner_id=eq.${userId}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'goals', filter: `owner_id=eq.${userId}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, onChange)
        .subscribe();
      return () => { void db.removeChannel(channel); };
    },
  };
}
