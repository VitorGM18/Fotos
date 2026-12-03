import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import type { MobileSessionRecord } from '../types/media';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isMobileSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const mobileSupabase: SupabaseClient | null = isMobileSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export async function ensureMobileUserId(): Promise<string | null> {
  if (!mobileSupabase) return null;
  const { data } = await mobileSupabase.auth.getSession();
  if (data.session?.user?.id) return data.session.user.id;
  const { data: anon, error } = await mobileSupabase.auth.signInAnonymously();
  if (error) return null;
  return anon.user?.id ?? null;
}

export async function syncMobileSessionToSupabase(
  record: MobileSessionRecord
): Promise<void> {
  if (!mobileSupabase) return;
  const userId = await ensureMobileUserId();
  if (!userId) return;

  await mobileSupabase.from('swipe_sessions').upsert(
    {
      id: record.id,
      user_id: userId,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      status: 'completed',
      filter_key: 'all',
      filter_label: record.filterLabel,
      reviewed_count: record.reviewedCount,
      kept_count: record.keptCount,
      marked_delete_count: 0,
      deleted_count: record.deletedCount,
      freed_bytes: record.freedBytes,
      ended_at: record.endedAt,
    },
    { onConflict: 'id' }
  );
}
