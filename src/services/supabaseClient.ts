import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('seu-projeto') &&
    !supabaseAnonKey.includes('sua-chave')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

let userIdPromise: Promise<string | null> | null = null;

export async function ensureSupabaseUserId(): Promise<string | null> {
  if (!supabase) return null;
  if (!userIdPromise) {
    userIdPromise = (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData.session?.user?.id) {
          return sessionData.session.user.id;
        }
        const { data: anonData, error } = await supabase.auth.signInAnonymously();
        if (error) {
          userIdPromise = null;
          return null;
        }
        return anonData.user?.id ?? null;
      } catch {
        userIdPromise = null;
        return null;
      }
    })();
  }
  return userIdPromise;
}
