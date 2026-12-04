-- SWIPE GALLERY: Perfis de Usuário, Login individual e Painel Admin
-- Execute este script no SQL Editor do Supabase.

-- 1. Tabela de perfis de usuário (1:1 com auth.users)
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_user_profiles_last_seen
  on public.user_profiles (last_seen_at desc);

-- 2. Função auxiliar SECURITY DEFINER para checar admin sem recursão de RLS
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.user_profiles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

-- 3. Trigger para criar perfil automaticamente quando um usuário se cadastra
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (user_id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, 'usuario@local'),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'Usuario'), '@', 1)),
    'user'
  )
  on conflict (user_id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

-- 4. Impedir que usuário comum altere a própria coluna role para 'admin'
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_role_guard', true) = 'true' then
    return new;
  end if;
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Apenas administradores podem alterar permissões de usuário.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.user_profiles;
create trigger trg_prevent_role_escalation
  before update on public.user_profiles
  for each row execute function public.prevent_role_escalation();

-- 5. Row Level Security (RLS)
alter table public.user_profiles enable row level security;

create policy "user_profiles_select_self_or_admin"
  on public.user_profiles for select
  using (auth.uid() = user_id or public.is_admin());

create policy "user_profiles_insert_self"
  on public.user_profiles for insert
  with check (auth.uid() = user_id and role = 'user');

create policy "user_profiles_update_self_or_admin"
  on public.user_profiles for update
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

-- Permitir que admins visualizem estatísticas de sessões de todos os usuários
create policy "swipe_sessions_admin_select_all"
  on public.swipe_sessions for select
  using (public.is_admin());

-- Backfill para usuários já existentes em auth.users (caso já existam)
insert into public.user_profiles (user_id, email, full_name, role)
select
  id,
  coalesce(email, 'usuario@anonimo'),
  coalesce(raw_user_meta_data ->> 'full_name', split_part(coalesce(email, 'Usuario'), '@', 1)),
  'user'
from auth.users
on conflict (user_id) do nothing;
