-- Urban Alchemy shared platform foundation
-- Apply once in Supabase SQL Editor, or through Supabase migrations.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- One public-facing profile per Supabase identity. Email stays in auth.users.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text,
  display_name text not null default 'Player',
  avatar_path text,
  bio text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_handle_format check (
    handle is null or handle ~ '^[a-zA-Z0-9_]{3,24}$'
  )
);

create unique index if not exists profiles_handle_lower_unique
  on public.profiles (lower(handle))
  where handle is not null;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'Player')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
grant select, insert, update on public.profiles to authenticated;

drop policy if exists "Profiles are visible to signed-in players" on public.profiles;
create policy "Profiles are visible to signed-in players"
  on public.profiles for select to authenticated using (true);

drop policy if exists "Players update their own profile" on public.profiles;
create policy "Players update their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Players create their own profile" on public.profiles;
create policy "Players create their own profile"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

-- Private preferences shared by every module.
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists user_preferences_set_updated_at on public.user_preferences;
create trigger user_preferences_set_updated_at
before update on public.user_preferences
for each row execute function public.set_updated_at();

alter table public.user_preferences enable row level security;
grant select, insert, update, delete on public.user_preferences to authenticated;

drop policy if exists "Players manage their own preferences" on public.user_preferences;
create policy "Players manage their own preferences"
  on public.user_preferences for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Generic, non-content progress records. Suitable for chapters, onboarding,
-- quest participation and other module progress without storing raw submissions.
create table if not exists public.module_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_key text not null,
  item_key text not null,
  status text not null default 'in_progress'
    check (status in ('not_started', 'in_progress', 'completed')),
  progress jsonb not null default '{}'::jsonb
    check (jsonb_typeof(progress) = 'object'),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, module_key, item_key)
);

create index if not exists module_progress_user_module_idx
  on public.module_progress (user_id, module_key);

drop trigger if exists module_progress_set_updated_at on public.module_progress;
create trigger module_progress_set_updated_at
before update on public.module_progress
for each row execute function public.set_updated_at();

alter table public.module_progress enable row level security;
grant select, insert, update, delete on public.module_progress to authenticated;

drop policy if exists "Players manage their own module progress" on public.module_progress;
create policy "Players manage their own module progress"
  on public.module_progress for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Private inbox. Trusted server-side functions create notifications; clients
-- can only read and mark their own notifications as read.
create table if not exists public.platform_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  module_key text not null,
  event_type text not null,
  title text not null,
  body text not null default '',
  href text,
  payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists platform_notifications_inbox_idx
  on public.platform_notifications (user_id, created_at desc);

alter table public.platform_notifications enable row level security;
grant select on public.platform_notifications to authenticated;
grant update (read_at) on public.platform_notifications to authenticated;

drop policy if exists "Players read their own notifications" on public.platform_notifications;
create policy "Players read their own notifications"
  on public.platform_notifications for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Players mark their own notifications read" on public.platform_notifications;
create policy "Players mark their own notifications read"
  on public.platform_notifications for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Public avatar delivery; writes are restricted to the owner's folder.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Players upload their own avatars" on storage.objects;
create policy "Players upload their own avatars"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Players update their own avatars" on storage.objects;
create policy "Players update their own avatars"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Players delete their own avatars" on storage.objects;
create policy "Players delete their own avatars"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Notifications can be subscribed to live by the owning player.
do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'platform_notifications'
  ) then
    alter publication supabase_realtime add table public.platform_notifications;
  end if;
end;
$$;
