import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/**
 * One client for the whole app. Null when .env is missing: the app still works,
 * on this device only, without accounts.
 * The publishable key is safe to ship in the app: Row Level Security decides who sees what.
 */
export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;
