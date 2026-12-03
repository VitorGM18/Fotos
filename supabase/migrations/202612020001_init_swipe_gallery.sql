-- SWIPE GALLERY: Estrutura mínima no Supabase (PostgreSQL + RLS)
-- Privacidade: nenhuma foto ou vídeo binário é enviado; apenas preferências,
-- histórico de sessões e assinaturas/decisões locais.

create extension if not exists pgcrypto;

-- 1. Preferências do usuário (1:1 com auth.users)
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  gesture_hint_seen boolean not null default false,
  default_filter text not null default 'all'
    check (default_filter in ('all', 'old', 'screenshots', 'duplicates', 'similar', 'videos', 'large')),
  default_sort_by text not null default 'date'
    check (default_sort_by in ('date', 'size', 'type')),
  default_sort_order text not null default 'desc'
    check (default_sort_order in ('asc', 'desc')),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at
  before update on public.user_preferences
  for each row
  execute function public.set_updated_at();

-- 2. Sessões de organização (1:N com auth.users)
create table if not exists public.swipe_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null default 'web'
    check (platform in ('web', 'android', 'ios')),
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed')),
  filter_key text not null default 'all'
    check (filter_key in ('all', 'old', 'screenshots', 'duplicates', 'similar', 'videos', 'large')),
  filter_label text not null,
  sort_by text not null default 'date'
    check (sort_by in ('date', 'size', 'type')),
  sort_order text not null default 'desc'
    check (sort_order in ('asc', 'desc')),
  reviewed_count integer not null default 0,
  kept_count integer not null default 0,
  marked_delete_count integer not null default 0,
  deleted_count integer not null default 0,
  freed_bytes bigint not null default 0,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create index if not exists idx_swipe_sessions_user_started
  on public.swipe_sessions (user_id, started_at desc);

-- 3. Decisões por mídia local (1:N com swipe_sessions e auth.users)
create table if not exists public.media_decisions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.swipe_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_media_key text not null,
  media_kind text not null check (media_kind in ('photo', 'video')),
  file_format text not null,
  size_bytes bigint not null default 0,
  d_hash text,
  media_created_at timestamptz,
  decision text not null check (decision in ('keep', 'marked_delete', 'deleted')),
  decided_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint uq_media_decisions_session_key unique (session_id, local_media_key)
);

create index if not exists idx_media_decisions_session_decided
  on public.media_decisions (session_id, decided_at desc);

-- Row Level Security (RLS)
alter table public.user_preferences enable row level security;
alter table public.swipe_sessions enable row level security;
alter table public.media_decisions enable row level security;

-- Políticas para user_preferences
create policy "user_preferences_select_own"
  on public.user_preferences for select
  using (auth.uid() = user_id);

create policy "user_preferences_insert_own"
  on public.user_preferences for insert
  with check (auth.uid() = user_id);

create policy "user_preferences_update_own"
  on public.user_preferences for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "user_preferences_delete_own"
  on public.user_preferences for delete
  using (auth.uid() = user_id);

-- Políticas para swipe_sessions
create policy "swipe_sessions_select_own"
  on public.swipe_sessions for select
  using (auth.uid() = user_id);

create policy "swipe_sessions_insert_own"
  on public.swipe_sessions for insert
  with check (auth.uid() = user_id);

create policy "swipe_sessions_update_own"
  on public.swipe_sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "swipe_sessions_delete_own"
  on public.swipe_sessions for delete
  using (auth.uid() = user_id);

-- Políticas para media_decisions
create policy "media_decisions_select_own"
  on public.media_decisions for select
  using (auth.uid() = user_id);

create policy "media_decisions_insert_own"
  on public.media_decisions for insert
  with check (auth.uid() = user_id);

create policy "media_decisions_update_own"
  on public.media_decisions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "media_decisions_delete_own"
  on public.media_decisions for delete
  using (auth.uid() = user_id);
