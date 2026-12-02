import { withNotes } from '../../core/planner';
import {
  acknowledge, diffPlanner, EMPTY, EMPTY_OUTBOX, enqueue, ensureUuids, keyOf, mergePulled, pendingCount, pushOrder,
  type Change, type EventRow, type Outbox, type PlannerData,
} from '../../core/sync';

/** Everything this device keeps, written as one record so data and queue never disagree. */
export type SyncedState = {
  v: 2;
  data: PlannerData;
  /** Edits the server has not confirmed yet. */
  outbox: Outbox;
  /** Server time of the newest row already pulled. */
  cursor: string | null;
  /** Account the local data belongs to; null = not signed in yet. */
  owner: string | null;
  /** Signed in on a device with nothing of its own yet: take the account's data instead of uploading defaults. */
  pristine?: boolean;
  /** Last repair version run on this device. */
  repaired?: number;
};

/** Port: where the device keeps its copy. */
export interface StateStorage {
  load(): Promise<SyncedState | null>;
  save(state: SyncedState): Promise<void>;
}

/**
 * 'network'  = could not reach the server: retry later.
 * 'server'   = reached it, but it failed for a reason that can pass (permissions, expired login, outage): retry later.
 * 'rejected' = the data itself is invalid (a constraint said no): retrying will never work.
 */
export class RemoteError extends Error {
  constructor(readonly kind: 'network' | 'server' | 'rejected', message: string) { super(message); }
}

/** Version of the one-time "re-send everything" repair. Bump to run it again on every device. */
const REPAIR = 1;
/** Repair rows carry this changed_at: they fill gaps on the server but lose to any real edit. */
const REPAIR_TIME = '1970-01-01T00:00:00.000Z';

/** Port: the server. */
export interface PlannerRemote {
  push(changes: Change[], events: EventRow[]): Promise<void>;
  pull(userId: string, since: string | null): Promise<{ rows: Change[]; cursor: string | null }>;
  subscribe(userId: string, onChange: () => void): () => void;
}

export type SyncStatus = {
  signedIn: boolean;
  /** Browser says online and the last request reached the server. */
  online: boolean;
  pending: number;
  phase: 'idle' | 'syncing' | 'error';
  lastSyncedAt: string | null;
  /** Rows the server refused (kept locally, not uploaded). */
  rejected: number;
  /** Last error from the server, as it said it (for the menu / bug reports). */
  lastError: string | null;
};

type Deps = {
  storage: StateStorage;
  remote: PlannerRemote | null;
  /** Starting data for a brand-new device. */
  defaults: () => PlannerData;
  now?: () => string;
  newId?: () => string;
  /** Delay before syncing after an edit, ms. */
  debounceMs?: number;
};

type Listener = () => void;

/**
 * Offline-first sync. Every edit is saved on the device at once and queued;
 * the queue is sent when the server is reachable, then the device pulls
 * what changed elsewhere. Newest edit wins per row.
 */
export class PlannerSync {
  private state: SyncedState;
  private user: string | null = null;
  private browserOnline = true;
  private reachable = true;
  private phase: SyncStatus['phase'] = 'idle';
  private lastSyncedAt: string | null = null;
  private rejected = 0;
  private lastError: string | null = null;
  private failures = 0;
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribe: (() => void) | null = null;
  private writing: Promise<void> = Promise.resolve();
  private listeners = new Set<Listener>();
  private snapshot: { data: PlannerData; status: SyncStatus };
  private readonly now: () => string;
  private readonly newId: () => string;

  private constructor(private readonly deps: Deps, state: SyncedState) {
    this.state = state;
    this.now = deps.now ?? (() => new Date().toISOString());
    this.newId = deps.newId ?? (() => crypto.randomUUID());
    this.snapshot = { data: state.data, status: this.status() };
  }

  static async open(deps: Deps): Promise<PlannerSync> {
    const newId = deps.newId ?? (() => crypto.randomUUID());
    const saved = await deps.storage.load();
    const base = saved ?? fresh(deps.defaults());
    const data = withNotes(ensureUuids(base.data, newId));
    const sync = new PlannerSync(deps, data === base.data ? base : { ...base, data });
    const repaired = sync.repairIfNeeded();
    if (!saved || data !== base.data || repaired) await sync.persist();
    return sync;
  }

  /**
   * Re-queue every local row once, marked as very old. The server keeps anything newer it
   * already has and inserts whatever it is missing. Rows waiting in the queue are left alone.
   */
  private repairIfNeeded(): boolean {
    if (!this.state.owner || (this.state.repaired ?? 0) >= REPAIR) return false;
    const queued = new Set(this.state.outbox.changes.map(keyOf));
    const all = diffPlanner(EMPTY, this.state.data, REPAIR_TIME, this.newId).changes.filter((c) => !queued.has(keyOf(c)));
    this.state = { ...this.state, repaired: REPAIR, outbox: enqueue(this.state.outbox, all, []) };
    return true;
  }

  // ---------------------------------------------------------------- reading

  get current() { return this.snapshot; }
  get owner() { return this.state.owner; }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ---------------------------------------------------------------- writing

  /** Save a new version of the data. Signed in: the difference is queued for the server. */
  commit(next: PlannerData) {
    let outbox = this.state.outbox;
    if (this.state.owner) {
      const { changes, events } = diffPlanner(this.state.data, next, this.now(), this.newId);
      if (changes.length || events.length) outbox = enqueue(outbox, changes, events);
    }
    this.state = { ...this.state, data: next, outbox };
    void this.persist();
    this.emit();
    if (this.user) this.kick();
  }

  /** Wait until everything written so far is on disk. */
  flushed() { return this.writing; }

  // ---------------------------------------------------------------- account

  /** Called when someone signs in (id) or out (null). */
  async setUser(userId: string | null) {
    if (userId === this.user) return;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.user = userId;
    if (!userId) { this.emit(); return; }

    if (this.state.owner && this.state.owner !== userId) {
      // the device holds someone else's data: start clean for this account
      this.state = fresh(ensureUuids(this.deps.defaults(), this.newId));
    }
    if (!this.state.owner) {
      const hasWork = this.state.data.goals.length > 0;
      const upload = hasWork ? diffPlanner(EMPTY, this.state.data, this.now(), this.newId) : null;
      this.state = {
        ...this.state, owner: userId, cursor: null, pristine: !hasWork, repaired: REPAIR,
        outbox: upload ? enqueue(EMPTY_OUTBOX, upload.changes, upload.events) : EMPTY_OUTBOX,
      };
      await this.persist();
    }
    if (this.deps.remote) this.unsubscribe = this.deps.remote.subscribe(userId, () => this.kick(300));
    this.emit();
    await this.syncNow();
  }

  /** Sign-out: forget this account's data on the device. */
  async discard() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.user = null;
    if (this.timer) clearTimeout(this.timer);
    this.state = fresh(ensureUuids(this.deps.defaults(), this.newId));
    await this.persist();
    this.emit();
  }

  /** Stop timers and live updates (tests, hot reload). */
  close() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  // ---------------------------------------------------------------- network

  setOnline(online: boolean) {
    this.browserOnline = online;
    if (online) { this.reachable = true; this.failures = 0; this.kick(0); }
    this.emit();
  }

  /** Push the queue, then pull. Calls made while one runs are merged into one more run. */
  syncNow(): Promise<void> {
    if (this.running) { this.again = true; return this.running; }
    this.running = this.run().finally(() => {
      this.running = null;
      if (this.again) { this.again = false; void this.syncNow(); }
    });
    return this.running;
  }

  private kick(ms = this.deps.debounceMs ?? 400) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.syncNow(); }, ms);
  }

  private async run() {
    const remote = this.deps.remote;
    const user = this.user;
    if (!remote || !user || !this.browserOnline) { this.emit(); return; }
    this.phase = 'syncing';
    this.emit();
    try {
      await this.push(remote);
      const { rows, cursor } = await remote.pull(user, this.state.cursor);
      if (this.user !== user) return;
      let { data, outbox } = this.state;
      if (this.state.pristine) {
        const accountHasData = rows.some((r) => r.table === 'categories' && !r.row.deleted_at);
        if (accountHasData) data = mergePulled(EMPTY, rows, []);
        else {
          const up = diffPlanner(EMPTY, data, this.now(), this.newId);
          outbox = enqueue(outbox, up.changes, up.events);
        }
      } else {
        data = mergePulled(data, rows, outbox.changes);
      }
      this.state = { ...this.state, data, outbox, cursor: cursor ?? this.state.cursor, pristine: false };
      await this.persist();
      if (pendingCount(this.state.outbox)) await this.push(remote);
      this.phase = 'idle';
      this.reachable = true;
      this.failures = 0;
      this.lastSyncedAt = this.now();
      if (!this.rejected) this.lastError = null;
    } catch (e) {
      this.phase = 'error';
      this.lastError = e instanceof Error ? e.message : String(e);
      if (e instanceof RemoteError && e.kind === 'network') this.reachable = false;
      this.failures++;
      this.kick(Math.min(60_000, 2_000 * 2 ** Math.min(this.failures, 5)));
    } finally {
      this.emit();
    }
  }

  private async push(remote: PlannerRemote) {
    const sent = this.state.outbox;
    if (!pendingCount(sent)) return;
    try {
      await remote.push(pushOrder(sent.changes), sent.events);
    } catch (e) {
      if (!(e instanceof RemoteError) || e.kind !== 'rejected') throw e;
      // one bad row must not block the rest: retry one by one and drop what the server refuses
      for (const c of pushOrder(sent.changes)) await this.pushOne(remote, [c], []);
      for (const ev of sent.events) await this.pushOne(remote, [], [ev]);
    }
    this.state = { ...this.state, outbox: acknowledge(this.state.outbox, sent) };
    await this.persist();
  }

  private async pushOne(remote: PlannerRemote, c: Change[], e: EventRow[]) {
    try { await remote.push(c, e); } catch (err) {
      if (err instanceof RemoteError && err.kind === 'rejected') { this.rejected++; this.lastError = err.message; }
      else throw err;
    }
  }

  // ---------------------------------------------------------------- internals

  private status(): SyncStatus {
    return {
      signedIn: this.user !== null,
      online: this.browserOnline && this.reachable,
      pending: pendingCount(this.state.outbox),
      phase: this.phase,
      lastSyncedAt: this.lastSyncedAt,
      rejected: this.rejected,
      lastError: this.lastError,
    };
  }

  private emit() {
    this.snapshot = { data: this.state.data, status: this.status() };
    for (const fn of this.listeners) fn();
  }

  private persist(): Promise<void> {
    const s = this.state;
    this.writing = this.writing.then(() => this.deps.storage.save(s)).catch(() => {});
    return this.writing;
  }
}

function fresh(data: PlannerData): SyncedState {
  return { v: 2, data, outbox: EMPTY_OUTBOX, cursor: null, owner: null, repaired: REPAIR };
}
