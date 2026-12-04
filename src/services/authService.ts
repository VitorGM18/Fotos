import type { AdminOverview, AdminUserSummary, UserProfile, UserRole } from '../types/swipe';
import { isSupabaseConfigured, supabase } from './supabaseClient';

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha inválidos.';
  }
  if (lower.includes('user already registered')) {
    return 'Este e-mail já está cadastrado. Tente entrar.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de entrar (ou desative a confirmação de e-mail no Supabase).';
  }
  if (lower.includes('invalid email')) {
    return 'Informe um endereço de e-mail válido.';
  }
  return message;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado neste ambiente.' };
  }
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) return { ok: false, error: translateAuthError(error.message) };
  return { ok: true };
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string
): Promise<{ ok: boolean; needsEmailConfirmation?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado neste ambiente.' };
  }
  const cleanName = fullName.trim() || email.split('@')[0];
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { full_name: cleanName },
    },
  });
  if (error) return { ok: false, error: translateAuthError(error.message) };
  if (!data.session) {
    return { ok: true, needsEmailConfirmation: true };
  }
  return { ok: true, needsEmailConfirmation: false };
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function fetchCurrentUserProfile(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) return null;

  const { data, error } = await supabase
    .from('user_profiles')
    .select('user_id, email, full_name, role, last_seen_at, created_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    console.error('[SWIPE GALLERY] Erro ao consultar user_profiles:', error.message);
  }

  if (!error && data) {
    // Update last_seen_at in background
    void supabase
      .from('user_profiles')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('user_id', user.id);

    return {
      userId: data.user_id as string,
      email: data.email as string,
      fullName: (data.full_name as string | null) ?? (user.email ?? 'Usuário'),
      role: (data.role as UserRole) ?? 'user',
      lastSeenAt: data.last_seen_at as string,
      createdAt: data.created_at as string,
    };
  }

  // Fallback only if profile row genuinely didn't exist yet
  const fallbackName =
    (user.user_metadata?.full_name as string | undefined) ??
    user.email?.split('@')[0] ??
    'Usuário';

  if (!error && !data) {
    await supabase.from('user_profiles').insert({
      user_id: user.id,
      email: user.email ?? 'usuario@local',
      full_name: fallbackName,
      role: 'user',
      last_seen_at: new Date().toISOString(),
    });
  }

  return {
    userId: user.id,
    email: user.email ?? 'usuario@local',
    fullName: fallbackName,
    role: 'user',
    lastSeenAt: new Date().toISOString(),
    createdAt: user.created_at ?? new Date().toISOString(),
  };
}

export async function fetchAdminOverviewByPin(pin: string): Promise<{
  data: AdminOverview | null;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: 'Supabase não configurado.' };
  }

  const { data, error } = await supabase.rpc('get_admin_overview', { p_pin: pin });
  if (error) {
    if (error.message.toLowerCase().includes('pin')) {
      return { data: null, error: 'PIN de administrador incorreto.' };
    }
    if (error.message.toLowerCase().includes('get_admin_overview')) {
      return {
        data: null,
        error: 'Função get_admin_overview não encontrada no Supabase. Execute a SQL do PIN primeiro.',
      };
    }
    return { data: null, error: error.message };
  }

  return { data: data as AdminOverview };
}

export async function updateAdminPin(
  currentPin: string,
  newPin: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { error } = await supabase.rpc('update_admin_pin', {
    p_current_pin: currentPin,
    p_new_pin: newPin,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function adminSetUserRole(
  pin: string,
  targetUserId: string,
  newRole: UserRole
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { error } = await supabase.rpc('admin_set_user_role', {
    p_pin: pin,
    p_target_user_id: targetUserId,
    p_new_role: newRole,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function adminRemoveUser(
  pin: string,
  targetUserId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase não configurado.' };
  }
  const { error } = await supabase.rpc('admin_remove_user', {
    p_pin: pin,
    p_target_user_id: targetUserId,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function fetchAdminOverview(): Promise<{
  data: AdminOverview | null;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { data: null, error: 'Supabase não configurado.' };
  }

  const [{ data: profiles, error: pErr }, { data: sessions, error: sErr }] =
    await Promise.all([
      supabase
        .from('user_profiles')
        .select('user_id, email, full_name, role, last_seen_at, created_at')
        .order('last_seen_at', { ascending: false }),
      supabase
        .from('swipe_sessions')
        .select('user_id, freed_bytes'),
    ]);

  if (pErr) {
    return { data: null, error: 'Sem permissão ou tabela user_profiles não encontrada.' };
  }

  const sessionAgg = new Map<string, { count: number; freed: number }>();
  let totalSessions = 0;
  let totalFreedBytes = 0;

  if (!sErr && Array.isArray(sessions)) {
    for (const s of sessions) {
      totalSessions++;
      const freed = Number(s.freed_bytes ?? 0);
      totalFreedBytes += freed;
      const uid = s.user_id as string;
      const prev = sessionAgg.get(uid) ?? { count: 0, freed: 0 };
      sessionAgg.set(uid, { count: prev.count + 1, freed: prev.freed + freed });
    }
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  let adminCount = 0;
  let activeLast24h = 0;
  let activeLast7d = 0;

  const users: AdminUserSummary[] = (profiles ?? []).map((p) => {
    const role = (p.role as UserRole) ?? 'user';
    if (role === 'admin') adminCount++;
    const seenMs = new Date(p.last_seen_at as string).getTime();
    if (now - seenMs <= dayMs) activeLast24h++;
    if (now - seenMs <= 7 * dayMs) activeLast7d++;
    const agg = sessionAgg.get(p.user_id as string) ?? { count: 0, freed: 0 };

    return {
      userId: p.user_id as string,
      email: p.email as string,
      fullName: (p.full_name as string | null) ?? (p.email as string),
      role,
      lastSeenAt: p.last_seen_at as string,
      createdAt: p.created_at as string,
      sessionsCount: agg.count,
      totalFreedBytes: agg.freed,
    };
  });

  return {
    data: {
      totalUsers: users.length,
      adminCount,
      activeLast24h,
      activeLast7d,
      totalSessions,
      totalFreedBytes,
      users,
    },
  };
}
