-- SWIPE GALLERY: PIN configurável no banco + ações administrativas (RPCs SECURITY DEFINER)

create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- Bloqueia leitura/escrita direta pelo cliente (somente funções SECURITY DEFINER acessam)
alter table public.app_settings enable row level security;

insert into public.app_settings (key, value)
values ('admin_pin', '2026')
on conflict (key) do nothing;

-- Atualiza get_admin_overview para ler o PIN de app_settings
create or replace function public.get_admin_overview(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_expected_pin text;
  v_result jsonb;
begin
  select value into v_expected_pin from public.app_settings where key = 'admin_pin';
  v_expected_pin := coalesce(v_expected_pin, '2026');

  if coalesce(trim(p_pin), '') <> v_expected_pin then
    raise exception 'PIN de administrador incorreto.';
  end if;

  with user_rows as (
    select
      u.id as user_id,
      coalesce(u.email, 'usuario@anonimo') as email,
      coalesce(up.full_name, u.raw_user_meta_data ->> 'full_name', split_part(coalesce(u.email, 'Usuario'), '@', 1)) as full_name,
      coalesce(up.role, 'user') as role,
      coalesce(up.last_seen_at, u.last_sign_in_at, u.created_at) as last_seen_at,
      u.created_at as created_at,
      coalesce(s.cnt, 0) as sessions_count,
      coalesce(s.freed, 0) as total_freed_bytes
    from auth.users u
    left join public.user_profiles up on up.user_id = u.id
    left join (
      select user_id, count(*)::int as cnt, coalesce(sum(freed_bytes), 0)::bigint as freed
      from public.swipe_sessions group by user_id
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
      select jsonb_agg(jsonb_build_object(
        'userId', user_id, 'email', email, 'fullName', full_name, 'role', role,
        'lastSeenAt', last_seen_at, 'createdAt', created_at,
        'sessionsCount', sessions_count, 'totalFreedBytes', total_freed_bytes
      )) from user_rows
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- Alterar PIN do administrador
create or replace function public.update_admin_pin(p_current_pin text, p_new_pin text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected_pin text;
  v_clean_new text := trim(coalesce(p_new_pin, ''));
begin
  select value into v_expected_pin from public.app_settings where key = 'admin_pin';
  v_expected_pin := coalesce(v_expected_pin, '2026');

  if coalesce(trim(p_current_pin), '') <> v_expected_pin then
    raise exception 'PIN atual incorreto.';
  end if;
  if length(v_clean_new) < 4 then
    raise exception 'O novo PIN deve ter pelo menos 4 caracteres.';
  end if;

  insert into public.app_settings (key, value, updated_at)
  values ('admin_pin', v_clean_new, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();

  return true;
end;
$$;

-- Alterar cargo de usuário (user/admin)
create or replace function public.admin_set_user_role(p_pin text, p_target_user_id uuid, p_new_role text)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_expected_pin text;
begin
  select value into v_expected_pin from public.app_settings where key = 'admin_pin';
  if coalesce(trim(p_pin), '') <> coalesce(v_expected_pin, '2026') then
    raise exception 'PIN de administrador incorreto.';
  end if;
  if p_new_role not in ('user', 'admin') then
    raise exception 'Cargo inválido.';
  end if;

  perform set_config('app.bypass_role_guard', 'true', true);

  insert into public.user_profiles (user_id, email, full_name, role)
  select id, coalesce(email, 'usuario@local'), coalesce(raw_user_meta_data ->> 'full_name', email), p_new_role
  from auth.users where id = p_target_user_id
  on conflict (user_id) do update set role = p_new_role;

  return true;
end;
$$;

-- Remover usuário do app
create or replace function public.admin_remove_user(p_pin text, p_target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare v_expected_pin text;
begin
  select value into v_expected_pin from public.app_settings where key = 'admin_pin';
  if coalesce(trim(p_pin), '') <> coalesce(v_expected_pin, '2026') then
    raise exception 'PIN de administrador incorreto.';
  end if;

  delete from auth.users where id = p_target_user_id;
  return true;
end;
$$;

grant execute on function public.get_admin_overview(text) to anon, authenticated;
grant execute on function public.update_admin_pin(text, text) to anon, authenticated;
grant execute on function public.admin_set_user_role(text, uuid, text) to anon, authenticated;
grant execute on function public.admin_remove_user(text, uuid) to anon, authenticated;
