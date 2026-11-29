import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

function looksValid(u: string): boolean {
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isConfigured = Boolean(url && anonKey && looksValid(url));
export const supabaseUrl = url;

/**
 * The Supabase client. Only use it when `isConfigured` is true — the app
 * renders a setup screen otherwise, so pages never see the placeholder.
 */
export const supabase: SupabaseClient = isConfigured
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'wb-bustime-admin-auth' },
    })
  : (null as unknown as SupabaseClient);
