import type {
  AnalyzedMedia,
  OrganizationFilter,
  SessionHistoryItem,
  SortBy,
  SortOrder,
} from '../types/swipe';
import { ensureSupabaseUserId, isSupabaseConfigured, supabase } from './supabaseClient';

export interface UserPreferences {
  gestureHintSeen: boolean;
  defaultFilter: OrganizationFilter;
  defaultSortBy: SortBy;
  defaultSortOrder: SortOrder;
}

const DEFAULT_PREFS: UserPreferences = {
  gestureHintSeen: false,
  defaultFilter: 'all',
  defaultSortBy: 'date',
  defaultSortOrder: 'desc',
};

const LOCAL_SESSIONS_KEY = 'swipe_gallery_sessions';
const LOCAL_PREFS_KEY = 'swipe_gallery_prefs';

export function buildLocalMediaKey(item: Pick<AnalyzedMedia, 'relativePath' | 'sizeBytes' | 'createdAt'>): string {
  return `${item.relativePath}:${item.sizeBytes}:${item.createdAt}`;
}

export async function loadUserPreferences(): Promise<UserPreferences> {
  if (isSupabaseConfigured && supabase) {
    const userId = await ensureSupabaseUserId();
    if (userId) {
      const { data, error } = await supabase
        .from('user_preferences')
        .select('gesture_hint_seen, default_filter, default_sort_by, default_sort_order')
        .eq('user_id', userId)
        .maybeSingle();

      if (!error && data) {
        return {
          gestureHintSeen: Boolean(data.gesture_hint_seen),
          defaultFilter: (data.default_filter as OrganizationFilter) ?? 'all',
          defaultSortBy: (data.default_sort_by as SortBy) ?? 'date',
          defaultSortOrder: (data.default_sort_order as SortOrder) ?? 'desc',
        };
      }
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (raw) {
      return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UserPreferences>) };
    }
    const hintSeen = localStorage.getItem('swipe_gallery_hint_seen') === '1';
    return { ...DEFAULT_PREFS, gestureHintSeen: hintSeen };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function saveUserPreferences(prefs: UserPreferences): Promise<void> {
  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
    if (prefs.gestureHintSeen) {
      localStorage.setItem('swipe_gallery_hint_seen', '1');
    }
  } catch {
    // Ignore storage quota errors
  }

  if (isSupabaseConfigured && supabase) {
    const userId = await ensureSupabaseUserId();
    if (userId) {
      await supabase.from('user_preferences').upsert(
        {
          user_id: userId,
          gesture_hint_seen: prefs.gestureHintSeen,
          default_filter: prefs.defaultFilter,
          default_sort_by: prefs.defaultSortBy,
          default_sort_order: prefs.defaultSortOrder,
        },
        { onConflict: 'user_id' }
      );
    }
  }
}

export async function loadSessionHistory(): Promise<SessionHistoryItem[]> {
  if (isSupabaseConfigured && supabase) {
    const userId = await ensureSupabaseUserId();
    if (userId) {
      const { data, error } = await supabase
        .from('swipe_sessions')
        .select(
          'id, started_at, ended_at, filter_label, reviewed_count, kept_count, marked_delete_count, deleted_count, freed_bytes'
        )
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .limit(20);

      if (!error && Array.isArray(data)) {
        return data.map((row) => ({
          id: row.id as string,
          startedAt: row.started_at as string,
          endedAt: (row.ended_at as string | null) ?? (row.started_at as string),
          filterLabel: row.filter_label as string,
          reviewedCount: Number(row.reviewed_count ?? 0),
          keptCount: Number(row.kept_count ?? 0),
          markedDeleteCount: Number(row.marked_delete_count ?? 0),
          deletedCount: Number(row.deleted_count ?? 0),
          freedBytes: Number(row.freed_bytes ?? 0),
        }));
      }
    }
  }

  if (isSupabaseConfigured) {
    try {
      const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
      return raw ? (JSON.parse(raw) as SessionHistoryItem[]) : [];
    } catch {
      return [];
    }
  }

  try {
    const res = await fetch('/api/sessions');
    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { sessions: SessionHistoryItem[] };
      return data.sessions;
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
    return raw ? (JSON.parse(raw) as SessionHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveSessionRecord(
  entry: SessionHistoryItem,
  meta: {
    filterKey: OrganizationFilter;
    sortBy: SortBy;
    sortOrder: SortOrder;
    status: 'in_progress' | 'completed';
  }
): Promise<void> {
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
    const existing = raw ? (JSON.parse(raw) as SessionHistoryItem[]) : [];
    const next = [entry, ...existing.filter((s) => s.id !== entry.id)].slice(0, 20);
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }

  if (isSupabaseConfigured) {
    if (supabase) {
      const userId = await ensureSupabaseUserId();
      if (userId) {
        await supabase.from('swipe_sessions').upsert(
          {
            id: entry.id,
            user_id: userId,
            platform: 'web',
            status: meta.status,
            filter_key: meta.filterKey,
            filter_label: entry.filterLabel,
            sort_by: meta.sortBy,
            sort_order: meta.sortOrder,
            reviewed_count: entry.reviewedCount,
            kept_count: entry.keptCount,
            marked_delete_count: entry.markedDeleteCount,
            deleted_count: entry.deletedCount,
            freed_bytes: entry.freedBytes,
            started_at: entry.startedAt,
            ended_at: meta.status === 'completed' ? entry.endedAt : null,
          },
          { onConflict: 'id' }
        );
      }
    }
    return;
  }

  try {
    await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  } catch {
    // Ignore offline fallback
  }
}

export async function syncMediaDecision(
  sessionId: string,
  item: AnalyzedMedia,
  decision: 'keep' | 'marked_delete' | 'deleted'
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const userId = await ensureSupabaseUserId();
  if (!userId) return;

  await supabase.from('media_decisions').upsert(
    {
      session_id: sessionId,
      user_id: userId,
      local_media_key: buildLocalMediaKey(item),
      media_kind: item.kind,
      file_format: item.format,
      size_bytes: item.sizeBytes,
      d_hash: item.dHash,
      media_created_at: item.createdAt,
      decision,
      decided_at: new Date().toISOString(),
      deleted_at: decision === 'deleted' ? new Date().toISOString() : null,
    },
    { onConflict: 'session_id,local_media_key' }
  );
}

export async function removeMediaDecision(sessionId: string, item: AnalyzedMedia): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  const userId = await ensureSupabaseUserId();
  if (!userId) return;

  await supabase
    .from('media_decisions')
    .delete()
    .eq('session_id', sessionId)
    .eq('user_id', userId)
    .eq('local_media_key', buildLocalMediaKey(item));
}
