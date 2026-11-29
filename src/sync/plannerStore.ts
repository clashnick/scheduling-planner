import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { DEFAULT_CATEGORIES } from '../../core/planner';
import { createBrowserStateStorage } from '../adapters/browserStateStorage';
import { supabase } from '../adapters/supabase';
import { createSupabasePlannerRemote } from '../adapters/supabasePlannerRemote';
import { PlannerSync } from './plannerSync';

let opening: Promise<PlannerSync> | null = null;

/**
 * The app's one sync engine, wired to the browser:
 * online/offline events, coming back to the app, and sign-in / sign-out.
 */
export function openPlannerSync(): Promise<PlannerSync> {
  opening ??= (async () => {
    const sync = await PlannerSync.open({
      storage: createBrowserStateStorage(),
      remote: supabase ? createSupabasePlannerRemote(supabase) : null,
      defaults: () => ({ categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), goals: [] }),
    });

    sync.setOnline(navigator.onLine);
    window.addEventListener('online', () => sync.setOnline(true));
    window.addEventListener('offline', () => sync.setOnline(false));
    // back in the app (switched apps, phone unlocked): catch up
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void sync.syncNow(); });
    if (Capacitor.isNativePlatform()) {
      void NativeApp.addListener('resume', () => {
        void supabase?.auth.startAutoRefresh();
        void sync.syncNow();
      });
      void NativeApp.addListener('pause', () => { void supabase?.auth.stopAutoRefresh(); });
    }

    if (supabase) {
      const { data } = await supabase.auth.getSession();
      void sync.setUser(data.session?.user.id ?? null);
      supabase.auth.onAuthStateChange((_event, session) => {
        // run outside the auth callback (supabase-js advises against awaiting inside it)
        setTimeout(() => { void sync.setUser(session?.user.id ?? null); }, 0);
      });
    }
    return sync;
  })();
  return opening;
}
