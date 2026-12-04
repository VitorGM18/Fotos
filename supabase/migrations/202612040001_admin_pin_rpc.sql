-- SWIPE GALLERY: Acesso ao Painel Administrativo via PIN (SECURITY DEFINER RPC)
-- Altere o PIN padrão '2026' abaixo se desejar outra senha.

create or replace function public.get_admin_overview(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_expected_pin constant text := '2026';
  v_result jsonb;
begin
  if coalesce(trim(p_pin), '') <> v_expected_pin then
    raise exception 'PIN de administrador incorreto.';
  end if;

  with user_rows as (
    select
      u.id as user_id,
      coalesce(u.email, 'usuario@anonimo') as email,
      coalesce(
        up.full_name,
        u.raw_user_meta_data ->> 'full_name',
        split_part(coalesce(u.email, 'Usuario'), '@', 1)
      ) as full_name,
      coalesce(up.role, 'user') as role,
      coalesce(up.last_seen_at, u.last_sign_in_at, u.created_at) as last_seen_at,
      u.created_at as created_at,
      coalesce(s.sessions_count, 0) as sessions_count,
      coalesce(s.total_freed_bytes, 0) as total_freed_bytes
    from auth.users u
    left join public.user_profiles up on up.user_id = u.id
    left join (
      select
        user_id,
        count(*)::int as sessions_count,
        coalesce(sum(freed_bytes), 0)::bigint as total_freed_bytes
      from public.swipe_sessions
      group by user_id
    ) s on s.user_id = u.id
    order by last_seen_at desc
  )
  select jsonb_build_object(
    'totalUsers', (select count(*)::int from user_rows),
    'adminCount', (select count(*)::int from user_rows where role = 'admin'),
    'activeLast24h', (select count(*)::int from user_rows where last_seen_at >= now() - interval '24 hours'),
    'activeLast7d', (select count(*)::int from user_rows where last_seen_at >= now() - interval '7 days'),
    'totalSessions', (select coalesce(sum(sessions_count), 0)::int from user_rows),
    'totalFreedBytes', (select coalesce(sum(total_freed_bytes), 0)::bigint from user_rows),
    'users', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'userId', user_id,
          'email', email,
          'fullName', full_name,
          'role', role,
          'lastSeenAt', last_seen_at,
          'createdAt', created_at,
          'sessionsCount', sessions_count,
          'totalFreedBytes', total_freed_bytes
        )
      )
      from user_rows
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.get_admin_overview(text) to anon, authenticated;
