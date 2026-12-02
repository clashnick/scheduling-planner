import { goal, task } from '../../core/planner/fixtures';
import { keyOf, type Change, type EventRow, type PlannerData } from '../../core/sync';
import { classify } from '../adapters/supabasePlannerRemote';
import { PlannerSync, RemoteError, type PlannerRemote, type StateStorage, type SyncedState } from './plannerSync';

/** A tiny in-memory server that behaves like the real one: newest changed_at wins, updated_at is the server clock. */
class FakeServer {
  rows = new Map<string, Change & { updated_at: string; owner: string }>();
  events: EventRow[] = [];
  clock = 0;
  down = false;
  /** Permission problem: every push fails with a retryable server error. */
  denied = false;
  refuse = new Set<string>();
  listeners: (() => void)[] = [];

  remoteFor(user: string): PlannerRemote {
    return {
      push: async (changes, events) => {
        if (this.down) throw new RemoteError('network', 'Failed to fetch');
        if (this.denied) throw new RemoteError('server', '[42501] permission denied for table goals');
        const bad = changes.find((c) => this.refuse.has(c.row.id));
        if (bad) throw new RemoteError('rejected', `23514 ${bad.row.id}`);
        for (const c of changes) {
          const k = keyOf(c);
          const old = this.rows.get(k);
          if (old && old.row.changed_at > c.row.changed_at) continue;
          this.rows.set(k, { ...c, updated_at: String(++this.clock).padStart(6, '0'), owner: old?.owner ?? user });
        }
        for (const e of events) if (!this.events.some((x) => x.client_id === e.client_id)) this.events.push(e);
        this.listeners.forEach((f) => f());
      },
      pull: async (u, since) => {
        if (this.down) throw new RemoteError('network', 'Failed to fetch');
        const rows = [...this.rows.values()].filter((r) => r.owner === u && (!since || r.updated_at > since));
        const cursor = rows.reduce<string | null>((m, r) => (m && m > r.updated_at ? m : r.updated_at), since);
        return { rows: rows.map(({ table, row }) => ({ table, row }) as Change), cursor };
      },
      subscribe: (_u, fn) => { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; },
    };
  }
}

class MemoryStorage implements StateStorage {
  saved: SyncedState | null = null;
  async load() { return this.saved ? structuredClone(this.saved) : null; }
  async save(s: SyncedState) { this.saved = structuredClone(s); }
}

const defaults = (): PlannerData => ({ categories: [{ id: 'work', name: 'Ажил', icon: 'briefcase', color: 3, notes: [] }], goals: [] });
let clock = 0;
const now = () => new Date(Date.UTC(2026, 10, 29, 10, 0, clock++)).toISOString();

async function device(server: FakeServer, user: string, storage = new MemoryStorage()) {
  const s = await PlannerSync.open({ storage, remote: server.remoteFor(user), defaults, now, debounceMs: 60_000 });
  return { s, storage };
}
const withGoal = (d: PlannerData, name: string): PlannerData => ({
  ...d,
  goals: [...d.goals, goal({
    id: crypto.randomUUID(), name, categoryId: d.categories[0]!.id,
    tasks: [task({ id: crypto.randomUUID(), start: '2026-03-01', end: '2026-03-05' })],
  })],
});
const names = (s: PlannerSync) => s.current.data.goals.map((g) => g.name).sort();

let open: PlannerSync[] = [];
afterEach(() => { open.forEach((s) => s.close()); open = []; });
const track = <T extends { s: PlannerSync }>(d: T) => { open.push(d.s); return d; };

describe('PlannerSync', () => {
  it('a new device gets uuid ids for the default types', async () => {
    const { s } = track(await device(new FakeServer(), 'u1'));
    expect(s.current.data.categories[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('guest edits are not queued; signing in uploads everything once', async () => {
    const server = new FakeServer();
    const { s } = track(await device(server, 'u1'));
    s.commit(withGoal(s.current.data, 'IELTS'));
    expect(s.current.status.pending).toBe(0);
    await s.setUser('u1');
    expect(s.current.status.pending).toBe(0);
    expect([...server.rows.values()].map((r) => r.table).sort()).toEqual(['categories', 'goals', 'tasks']);
    expect(server.events.map((e) => e.kind)).toEqual(['goal.created']);
  });

  it('second device with nothing of its own takes the account data instead of uploading defaults', async () => {
    const server = new FakeServer();
    const a = track(await device(server, 'u1'));
    a.s.commit(withGoal(a.s.current.data, 'IELTS'));
    await a.s.setUser('u1');

    const b = track(await device(server, 'u1'));
    await b.s.setUser('u1');
    expect(names(b.s)).toEqual(['IELTS']);
    expect(b.s.current.data.categories).toEqual(a.s.current.data.categories);
    expect([...server.rows.values()].filter((r) => r.table === 'categories')).toHaveLength(1);
  });

  it('offline: edits stay queued, survive a restart, and upload when back online', async () => {
    const server = new FakeServer();
    const storage = new MemoryStorage();
    const a = track(await device(server, 'u1', storage));
    await a.s.setUser('u1');
    server.down = true;
    a.s.commit(withGoal(a.s.current.data, 'Offline goal'));
    await a.s.syncNow();
    expect(a.s.current.status).toMatchObject({ online: false, phase: 'error' });
    expect(a.s.current.status.pending).toBeGreaterThan(0);
    await a.s.flushed();
    a.s.close();

    // app closed and reopened while still offline: the queue is still there
    const again = track(await device(server, 'u1', storage));
    await again.s.setUser('u1');
    expect(again.s.current.status.pending).toBeGreaterThan(0);
    server.down = false;
    again.s.setOnline(true);
    await again.s.syncNow();
    expect(again.s.current.status).toMatchObject({ online: true, phase: 'idle', pending: 0 });
    expect([...server.rows.values()].some((r) => r.table === 'goals' && r.row.id === again.s.current.data.goals[0]!.id)).toBe(true);
  });

  it('edits on two devices meet; the newest edit of the same row wins', async () => {
    const server = new FakeServer();
    const a = track(await device(server, 'u1'));
    a.s.commit(withGoal(a.s.current.data, 'Shared'));
    await a.s.setUser('u1');
    const b = track(await device(server, 'u1'));
    await b.s.setUser('u1');

    const rename = (s: PlannerSync, name: string) =>
      s.commit({ ...s.current.data, goals: s.current.data.goals.map((g) => ({ ...g, name })) });
    rename(b.s, 'from B (older)');
    rename(a.s, 'from A (newer)');
    await b.s.syncNow();
    await a.s.syncNow();
    await b.s.syncNow();
    expect(names(a.s)).toEqual(['from A (newer)']);
    expect(names(b.s)).toEqual(['from A (newer)']);
  });

  it('a delete on one device removes the goal on the other', async () => {
    const server = new FakeServer();
    const a = track(await device(server, 'u1'));
    a.s.commit(withGoal(withGoal(a.s.current.data, 'Keep'), 'Remove'));
    await a.s.setUser('u1');
    const b = track(await device(server, 'u1'));
    await b.s.setUser('u1');
    a.s.commit({ ...a.s.current.data, goals: a.s.current.data.goals.filter((g) => g.name !== 'Remove') });
    await a.s.syncNow();
    await b.s.syncNow();
    expect(names(b.s)).toEqual(['Keep']);
  });

  it('a row the server refuses does not block the rest of the queue', async () => {
    const server = new FakeServer();
    const a = track(await device(server, 'u1'));
    await a.s.setUser('u1');
    const next = withGoal(withGoal(a.s.current.data, 'Bad'), 'Good');
    server.refuse.add(next.goals[0]!.id);
    a.s.commit(next);
    await a.s.syncNow();
    expect(a.s.current.status).toMatchObject({ pending: 0, rejected: 1, phase: 'idle' });
    expect([...server.rows.values()].filter((r) => r.table === 'goals').map((r) => (r.row as { name: string }).name)).toEqual(['Good']);
  });

  it("signing in as a different account never mixes in the previous account's data", async () => {
    const server = new FakeServer();
    const a = track(await device(server, 'u1'));
    a.s.commit(withGoal(a.s.current.data, 'U1 private'));
    await a.s.setUser('u1');
    await a.s.setUser(null);
    await a.s.setUser('u2');
    expect(names(a.s)).toEqual([]);
    expect([...server.rows.values()].filter((r) => r.owner === 'u2' && r.table === 'goals')).toEqual([]);
  });

  it('permission errors keep the queue and retry; nothing is dropped', async () => {
    const server = new FakeServer();
    const a = track(await device(server, 'u1'));
    a.s.commit(withGoal(a.s.current.data, 'Mine'));
    server.denied = true;
    await a.s.setUser('u1');
    expect(a.s.current.status).toMatchObject({ phase: 'error', rejected: 0 });
    expect(a.s.current.status.pending).toBeGreaterThan(0);
    expect(a.s.current.status.lastError).toContain('42501');
    server.denied = false;
    await a.s.syncNow();
    expect(a.s.current.status).toMatchObject({ phase: 'idle', pending: 0 });
    expect([...server.rows.values()].some((r) => r.table === 'goals')).toBe(true);
  });

  it('repair: rows an older version dropped are re-sent once, without overwriting newer server data', async () => {
    const server = new FakeServer();
    const storage = new MemoryStorage();
    const a = track(await device(server, 'u1', storage));
    a.s.commit(withGoal(withGoal(a.s.current.data, 'Lost'), 'Edited on web'));
    await a.s.setUser('u1');
    await a.s.flushed();
    a.s.close();
    // simulate the old bug: the server never got "Lost", and "Edited on web" was renamed there later
    const lost = storage.saved!.data.goals.find((g) => g.name === 'Lost')!.id;
    const edited = storage.saved!.data.goals.find((g) => g.name === 'Edited on web')!.id;
    for (const k of [...server.rows.keys()]) {
      const r = server.rows.get(k)!;
      if (r.row.id === lost || (r.table === 'tasks' && (r.row as { goal_id: string }).goal_id === lost)) server.rows.delete(k);
      if (r.row.id === edited) server.rows.set(k, { ...r, row: { ...r.row, name: 'Renamed on web', changed_at: '2026-12-01T00:00:00.000Z' } as never, updated_at: '999999' });
    }
    storage.saved = { ...storage.saved!, repaired: undefined } as never;

    const again = track(await device(server, 'u1', storage));
    await again.s.setUser('u1');
    const serverGoals = [...server.rows.values()].filter((r) => r.table === 'goals').map((r) => (r.row as { name: string }).name).sort();
    expect(serverGoals).toEqual(['Lost', 'Renamed on web']);
    expect(names(again.s)).toEqual(['Lost', 'Renamed on web']);

    // runs only once
    await again.s.flushed();
    again.s.close();
    const third = track(await device(server, 'u1', storage));
    expect(third.s.current.status.pending).toBe(0);
  });

  it('sign-out discards the local copy', async () => {
    const server = new FakeServer();
    const a = track(await device(server, 'u1'));
    a.s.commit(withGoal(a.s.current.data, 'Mine'));
    await a.s.setUser('u1');
    await a.s.discard();
    expect(a.s.current.data.goals).toEqual([]);
    expect(a.s.owner).toBeNull();
  });
});

describe('classify (Supabase error codes)', () => {
  it('drops only data errors; permissions, expired login and outages are retried', () => {
    expect(classify(undefined)).toBe('network');
    expect(classify('23514')).toBe('rejected');   // check constraint
    expect(classify('22001')).toBe('rejected');   // value too long
    expect(classify('42501')).toBe('server');     // permission denied
    expect(classify('PGRST301')).toBe('server');  // expired login
    expect(classify('503')).toBe('server');
  });
});
