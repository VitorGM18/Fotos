-- SWIPE GALLERY: Hardening de Segurança do Painel Administrativo
-- 1) PIN com hash (pgcrypto) + bloqueio contra força bruta (5 tentativas / 15 min)
-- 2) Token temporário de sessão admin (10 min) em vez de trafegar PIN em memória
-- 3) Dupla verificação (Token + auth.uid() Admin) e bloqueio de autoexclusão

create extension if not exists pgcrypto;

-- Migra PIN em texto puro para hash bcrypt em app_settings
do $$
declare
  v_plain text;
begin
  select value into v_plain from public.app_settings where key = 'admin_pin';
  if v_plain is not null then
    insert into public.app_settings (key, value, updated_at)
    values ('admin_pin_hash', crypt(v_plain, gen_salt('bf')), now())
    on conflict (key) do nothing;
    delete from public.app_settings where key = 'admin_pin';
  else
    insert into public.app_settings (key, value, updated_at)
    values ('admin_pin_hash', crypt('2026', gen_salt('bf')), now())
    on conflict (key) do nothing;
  end if;
end $$;

-- Controle de tentativas falhas de PIN
create table if not exists public.admin_pin_attempts (
  id integer primary key default 1 check (id = 1),
  failed_count integer not null default 0,
  locked_until timestamptz
);
alter table public.admin_pin_attempts enable row level security;
insert into public.admin_pin_attempts (id, failed_count, locked_until)
values (1, 0, null)
on conflict (id) do nothing;

-- Sessões temporárias de administrador
create table if not exists public.admin_sessions (
  token uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.admin_sessions enable row level security;

-- Helper: valida PIN com hash e aplica bloqueio após 5 falhas
create or replace function public.verify_and_track_admin_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_attempts public.admin_pin_attempts%rowtype;
  v_clean text := trim(coalesce(p_pin, ''));
begin
  select * into v_attempts from public.admin_pin_attempts where id = 1 for update;
  if v_attempts.locked_until is not null and v_attempts.locked_until > now() then
    raise exception 'Muitas tentativas incorretas. Tente novamente em alguns minutos.';
  end if;

  select value into v_hash from public.app_settings where key = 'admin_pin_hash';
  if v_hash is null or v_clean = '' or crypt(v_clean, v_hash) <> v_hash then
    update public.admin_pin_attempts
    set
      failed_count = case when locked_until is not null and locked_until <= now() then 1 else failed_count + 1 end,
      locked_until = case
        when (case when locked_until is not null and locked_until <= now() then 1 else failed_count + 1 end) >= 5
        then now() + interval '15 minutes'
        else null
      end
    where id = 1;
    raise exception 'PIN de administrador incorreto.';
  end if;

  update public.admin_pin_attempts set failed_count = 0, locked_until = null where id = 1;
  return true;
end;
$$;

-- Helper interno: monta JSON de visão geral
create or replace function public._build_admin_overview_json()
returns jsonb
language sql
security definer
set search_path = public, auth
as $$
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
  );
$$;

-- Inicia sessão admin temporária (10 min) a partir do PIN
create or replace function public.start_admin_session(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_token uuid;
begin
  perform public.verify_and_track_admin_pin(p_pin);
  delete from public.admin_sessions where expires_at <= now();

  insert into public.admin_sessions (user_id, expires_at)
  values (auth.uid(), now() + interval '10 minutes')
  returning token into v_token;

  return jsonb_build_object(
    'token', v_token,
    'overview', public._build_admin_overview_json()
  );
end;
$$;

-- Recarrega visão geral usando token temporário válido
create or replace function public.get_admin_overview_by_token(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not exists (
    select 1 from public.admin_sessions
    where token = p_token and expires_at > now()
  ) then
    raise exception 'Sessão administrativa expirada. Digite o PIN novamente.';
  end if;

  return public._build_admin_overview_json();
end;
$$;

-- Encerra sessão admin ao sair
create or replace function public.revoke_admin_session(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.admin_sessions where token = p_token;
  return true;
end;
$$;

-- Altera PIN usando token + PIN atual (novo PIN >= 6 caracteres)
create or replace function public.update_admin_pin_with_token(p_token uuid, p_current_pin text, p_new_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean_new text := trim(coalesce(p_new_pin, ''));
begin
  if not exists (
    select 1 from public.admin_sessions
    where token = p_token and expires_at > now()
  ) then
    raise exception 'Sessão administrativa expirada.';
  end if;

  perform public.verify_and_track_admin_pin(p_current_pin);

  if length(v_clean_new) < 6 then
    raise exception 'O novo PIN deve ter pelo menos 6 caracteres.';
  end if;

  insert into public.app_settings (key, value, updated_at)
  values ('admin_pin_hash', crypt(v_clean_new, gen_salt('bf')), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();

  return true;
end;
$$;

-- Ações destrutivas exigem Token Admin válido + usuário autenticado com role = 'admin'
create or replace function public.admin_set_user_role_v2(p_token uuid, p_target_user_id uuid, p_new_role text)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not exists (
    select 1 from public.admin_sessions
    where token = p_token and expires_at > now()
  ) then
    raise exception 'Sessão administrativa expirada.';
  end if;

  if auth.uid() is null or not public.is_admin() then
    raise exception 'Para alterar cargos, entre também com sua conta Admin no aplicativo.';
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

create or replace function public.admin_remove_user_v2(p_token uuid, p_target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not exists (
    select 1 from public.admin_sessions
    where token = p_token and expires_at > now()
  ) then
    raise exception 'Sessão administrativa expirada.';
  end if;

  if auth.uid() is null or not public.is_admin() then
    raise exception 'Para remover usuários, entre também com sua conta Admin no aplicativo.';
  end if;

  if p_target_user_id = auth.uid() then
    raise exception 'Você não pode remover a sua própria conta.';
  end if;

  delete from auth.users where id = p_target_user_id;
  return true;
end;
$$;

-- Permissões mínimas: leitura/sessão para anon/authenticated; ações destrutivas apenas authenticated
grant execute on function public.start_admin_session(text) to anon, authenticated;
grant execute on function public.get_admin_overview_by_token(uuid) to anon, authenticated;
grant execute on function public.revoke_admin_session(uuid) to anon, authenticated;
grant execute on function public.update_admin_pin_with_token(uuid, text, text) to anon, authenticated;
grant execute on function public.admin_set_user_role_v2(uuid, uuid, text) to authenticated;
grant execute on function public.admin_remove_user_v2(uuid, uuid) to authenticated;

-- Revoga funções antigas inseguras baseadas em PIN direto
revoke execute on function public.admin_set_user_role(text, uuid, text) from anon, authenticated;
revoke execute on function public.admin_remove_user(text, uuid) from anon, authenticated;

-- Garante que get_admin_overview e update_admin_pin também usem admin_pin_hash
create or replace function public.get_admin_overview(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  perform public.verify_and_track_admin_pin(p_pin);
  return public._build_admin_overview_json();
end;
$$;

create or replace function public.update_admin_pin(p_current_pin text, p_new_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_clean_new text := trim(coalesce(p_new_pin, ''));
begin
  perform public.verify_and_track_admin_pin(p_current_pin);
  if length(v_clean_new) < 6 then
    raise exception 'O novo PIN deve ter pelo menos 6 caracteres.';
  end if;
  insert into public.app_settings (key, value, updated_at)
  values ('admin_pin_hash', crypt(v_clean_new, gen_salt('bf')), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;

notify pgrst, 'reload schema';
