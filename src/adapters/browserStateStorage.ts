import { get, set } from 'idb-keyval';
import { EMPTY_OUTBOX } from '../../core/sync';
import type { StateStorage, SyncedState } from '../sync/plannerSync';
import { createLocalPlannerRepository, hasLocalPlannerData } from './localPlannerRepository';

const KEY = 'planner.state.v2';

const isState = (s: unknown): s is SyncedState => !!s && typeof s === 'object' && (s as SyncedState).v === 2;

/**
 * Adapter: the device copy lives in IndexedDB (room for much more than localStorage,
 * and the same code works in the Android app and on the web).
 * If IndexedDB is unavailable (some private windows), it falls back to localStorage.
 * Data saved by older versions (localStorage keys) is picked up once.
 */
export function createBrowserStateStorage(local: Storage = window.localStorage): StateStorage {
  let useIdb = typeof indexedDB !== 'undefined';
  return {
    async load() {
      if (useIdb) {
        try {
          const s = await get(KEY);
          if (isState(s)) return s;
        } catch { useIdb = false; }
      }
      try {
        const s: unknown = JSON.parse(local.getItem(KEY) ?? 'null');
        if (isState(s)) return s;
      } catch { /* ignore */ }
      if (!hasLocalPlannerData(local)) return null;
      const data = await createLocalPlannerRepository(local).load();
      return { v: 2, data, outbox: EMPTY_OUTBOX, cursor: null, owner: null };
    },
    async save(state) {
      if (useIdb) {
        try { await set(KEY, state); return; } catch { useIdb = false; }
      }
      local.setItem(KEY, JSON.stringify(state));
    },
  };
}
